/* Version: 1.0.0 */
/* Updated: 2026-12-05 */

"use strict";

const API = "https://api.bybit.com/v5/market/mark-price-kline";
const SHARE_API = "https://ai-sistem-treader-share.shkeltinsh-b-r.workers.dev/api/share/mark-price";
const SYMBOL = "BTCUSDT";
const FRAMES = [
  { name: "15m", api: "15", ms: 900000 },
  { name: "1h", api: "60", ms: 3600000 }
];
const $ = (id) => document.getElementById(id);
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
let lastSharePayload = null;

function utc(ms) {
  return new Date(ms).toISOString().replace(".000Z", "Z");
}

function csvEscape(value) {
  const text = String(value ?? "");
  return /[",\n\r]/.test(text) ? '"' + text.replace(/"/g, '""') + '"' : text;
}

function makeCsv(rows) {
  const columns = ["timestamp", "timestamp_ms", "symbol", "interval", "price_type", "open", "high", "low", "close", "ohlc_valid", "quality_status"];
  return [columns.join(","), ...rows.map((row) => columns.map((column) => csvEscape(row[column])).join(","))].join("\r\n");
}

function download(name, content, type = "text/csv;charset=utf-8") {
  const blob = new Blob([type.startsWith("text/csv") ? "\uFEFF" : "", content], { type });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = name;
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
  setTimeout(() => URL.revokeObjectURL(url), 60000);
}

async function sha256(text) {
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(text));
  return [...new Uint8Array(digest)].map((byte) => byte.toString(16).padStart(2, "0")).join("");
}

async function getPage(params) {
  const url = API + "?" + new URLSearchParams(params).toString();
  for (let attempt = 0; attempt < 4; attempt += 1) {
    let response;
    try {
      response = await fetch(url, { method: "GET", cache: "no-store" });
    } catch (error) {
      throw new Error("Сетевая/CORS ошибка: " + error.message + ". Проверь подключение и доступ к api.bybit.com.");
    }
    if (response.status === 429 || response.status >= 500) {
      if (attempt < 3) { await sleep(700 * (attempt + 1)); continue; }
    }
    if (!response.ok) {
      const body = (await response.text()).slice(0, 300);
      throw new Error("Bybit HTTP " + response.status + ": " + body);
    }
    const data = await response.json();
    if (data.retCode !== 0) throw new Error("Bybit retCode " + data.retCode + ": " + data.retMsg);
    if (!data.result || !Array.isArray(data.result.list)) throw new Error("Неожиданный формат Mark Price ответа Bybit");
    return data.result.list;
  }
  throw new Error("Превышено число повторных запросов к Bybit");
}

function normalize(raw, frame) {
  if (!Array.isArray(raw) || raw.length !== 5) throw new Error("Ожидалось ровно пять полей Mark Price свечи");
  const timestamp = Number(raw[0]);
  const values = raw.slice(1).map(Number);
  if (!Number.isSafeInteger(timestamp) || !values.every(Number.isFinite)) throw new Error("Некорректные timestamp/OHLC");
  const [open, high, low, close] = values;
  const aligned = timestamp % frame.ms === 0;
  const inRangeValues = values.every((value) => value > 0);
  const ohlcValid = inRangeValues && high >= Math.max(open, close) && low <= Math.min(open, close) && high >= low;
  const valid = aligned && ohlcValid;
  return {
    timestamp: utc(timestamp), timestamp_ms: timestamp, symbol: SYMBOL, interval: frame.name,
    price_type: "MARK_PRICE", open: raw[1], high: raw[2], low: raw[3], close: raw[4],
    ohlc_valid: String(ohlcValid).toLowerCase(), quality_status: valid ? "valid" : "invalid",
    _valid: valid
  };
}

async function downloadSeries(frame, start, end, onPage) {
  const collected = new Map();
  let cursor = end - 1;
  let pageCount = 0;
  let previousOldest = null;
  let duplicates = 0;
  let outOfRange = 0;
  let invalidTimestamps = 0;

  while (cursor >= start) {
    const list = await getPage({
      category: "linear", symbol: SYMBOL, interval: frame.api,
      start: String(start), end: String(cursor), limit: "1000"
    });
    pageCount += 1;
    onPage(pageCount);
    if (!list.length) break;

    let oldest = Infinity;
    for (const raw of list) {
      const timestamp = Number(raw?.[0]);
      if (Number.isFinite(timestamp) && timestamp < oldest) oldest = timestamp;
      if (!Number.isSafeInteger(timestamp)) {
        invalidTimestamps += 1;
      } else if (timestamp >= start && timestamp < end) {
        if (collected.has(timestamp)) duplicates += 1;
        else collected.set(timestamp, normalize(raw, frame));
      } else {
        outOfRange += 1;
      }
    }
    if (!Number.isFinite(oldest) || oldest <= start) break;
    if (previousOldest !== null && oldest >= previousOldest) throw new Error("Пагинация не продвигается назад по времени");
    previousOldest = oldest;
    cursor = oldest - 1;
    if (cursor >= start) await sleep(250);
  }

  const rows = [...collected.values()].sort((a, b) => a.timestamp_ms - b.timestamp_ms);
  const present = new Set(rows.map((row) => row.timestamp_ms));
  let missing = 0;
  for (let timestamp = start; timestamp < end; timestamp += frame.ms) {
    if (!present.has(timestamp)) missing += 1;
  }
  const valid = rows.filter((row) => row._valid).map(({ _valid, ...row }) => row);
  const invalid = rows.filter((row) => !row._valid).map(({ _valid, ...row }) => row);
  return { rows: rows.map(({ _valid, ...row }) => row), valid, invalid,
    expected: (end - start) / frame.ms, missing, duplicates, outOfRange, invalidTimestamps, pageCount };
}

async function buildManifest(frame, start, end, data, csv) {
  return {
    schema_version: 1,
    exchange: "Bybit",
    api_version: "V5",
    endpoint: "/v5/market/mark-price-kline",
    category: "linear",
    symbol: SYMBOL,
    price_type: "MARK_PRICE",
    interval: frame.name,
    range_semantics: "[start, end)",
    requested_start: utc(start),
    requested_end: utc(end),
    first_candle: data.rows.length ? data.rows[0].timestamp : null,
    last_candle: data.rows.length ? data.rows[data.rows.length - 1].timestamp : null,
    retrieved_at: new Date().toISOString(),
    row_count: data.rows.length,
    quality: {
      expected: data.expected, received: data.rows.length, missing: data.missing,
      duplicates: data.duplicates, out_of_range: data.outOfRange, invalid_timestamps: data.invalidTimestamps, valid: data.valid.length, invalid: data.invalid.length,
      complete: data.missing === 0 && data.duplicates === 0 && data.outOfRange === 0 && data.invalidTimestamps === 0 && data.invalid.length === 0 && data.rows.length === data.expected
    },
    csv_sha256: await sha256(csv)
  };
}

function addResult(frame, data, manifest, csv, quarantineCsv) {
  const wrapper = document.createElement("article");
  wrapper.className = "result";
  const title = document.createElement("h3");
  title.textContent = SYMBOL + " · " + frame.name + " · MARK PRICE";
  wrapper.appendChild(title);
  const summary = document.createElement("p");
  summary.className = "note " + (manifest.quality.complete ? "good" : "warn");
  summary.textContent = "Получено: " + data.rows.length + " / " + data.expected +
    " · пропусков: " + data.missing + " · невалидных: " + data.invalid.length +
    " · дублей: " + data.duplicates + " · вне диапазона: " + data.outOfRange + " · неверных timestamp: " + data.invalidTimestamps + " · страниц: " + data.pageCount +
    " · SHA-256: " + manifest.csv_sha256.slice(0, 16) + "…";
  wrapper.appendChild(summary);

  const preview = document.createElement("details");
  const previewTitle = document.createElement("summary");
  previewTitle.textContent = "Просмотреть первые 10 свечей";
  preview.appendChild(previewTitle);
  const pre = document.createElement("pre");
  pre.className = "preview";
  pre.textContent = data.rows.slice(0, 10).map((row) =>
    [row.timestamp, row.open, row.high, row.low, row.close].join(" · ")
  ).join("\n") || "Нет полученных строк.";
  preview.appendChild(pre);
  wrapper.appendChild(preview);

  const actions = document.createElement("div");
  actions.className = "actions";
  const csvButton = document.createElement("button");
  csvButton.textContent = "Скачать CSV";
  csvButton.disabled = !data.rows.length;
  csvButton.addEventListener("click", () => download(SYMBOL + "_" + frame.name + "_mark-price.csv", csv));
  actions.appendChild(csvButton);
  const manifestButton = document.createElement("button");
  manifestButton.textContent = "Скачать Manifest";
  manifestButton.addEventListener("click", () => download(SYMBOL + "_" + frame.name + "_manifest.json", JSON.stringify(manifest, null, 2), "application/json"));
  actions.appendChild(manifestButton);
  if (data.invalid.length) {
    const quarantineButton = document.createElement("button");
    quarantineButton.textContent = "Скачать quarantine CSV";
    quarantineButton.addEventListener("click", () => download(SYMBOL + "_" + frame.name + "_quarantine.csv", quarantineCsv));
    actions.appendChild(quarantineButton);
  }
  wrapper.appendChild(actions);
  if (!manifest.quality.complete) {
    const warning = document.createElement("p");
    warning.className = "note warn";
    warning.textContent = "Набор неполный или содержит невалидные данные. Он сохранён для проверки, но не отмечен как готовый для бэктеста.";
    wrapper.appendChild(warning);
  }
  $("resultList").appendChild(wrapper);
}

async function createShare(datasets, days) {
  $("sharePanel").hidden = false;
  $("shareStatus").textContent = "Отправляем два набора и их manifests в хранилище…";
  $("shareStatus").className = "note";
  $("retryShare").disabled = true;
  try {
    const response = await fetch(SHARE_API, {
      method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ schema_version: 1, price_type: "MARK_PRICE", source: "Bybit V5 /v5/market/mark-price-kline", days, generated_at: new Date().toISOString(), datasets })
    });
    let result;
    try { result = await response.json(); }
    catch { throw new Error("Некорректный ответ сервиса (HTTP " + response.status + ")"); }
    if (!response.ok || !result.ok) throw new Error(result.error || ("HTTP " + response.status));
    $("shareUrl").value = result.url;
    $("shareStatus").textContent = "Общая ссылка на оба Mark Price набора создана. Хранение — 30 дней.";
    $("shareStatus").className = "note good";
  } catch (error) {
    $("shareStatus").textContent = "Не удалось создать общую ссылку: " + error.message + ". Обновлённый Worker должен быть развёрнут отдельно.";
    $("shareStatus").className = "note bad";
  } finally { $("retryShare").disabled = false; }
}

$("copyShare").addEventListener("click", async () => {
  const input = $("shareUrl");
  if (!input.value) { $("shareStatus").textContent = "Сначала сформируй общую ссылку."; return; }
  try {
    await navigator.clipboard.writeText(input.value);
    $("shareStatus").textContent = "Ссылка скопирована.";
  } catch {
    input.focus(); input.select();
    $("shareStatus").textContent = "Ссылка выделена. Используй команду «Копировать» в меню iPhone.";
  }
});
$("retryShare").addEventListener("click", () => {
  if (lastSharePayload) void createShare(lastSharePayload.datasets, lastSharePayload.days);
});

$("start").addEventListener("click", async () => {
  const button = $("start");
  button.disabled = true;
  $("results").hidden = true;
  $("sharePanel").hidden = true;
  $("shareUrl").value = "";
  $("resultList").replaceChildren();
  $("progress").value = 0;
  $("status").classList.remove("bad");
  const days = Number($("days").value);
  let done = 0;
  const datasets = [];
  try {
    for (const frame of FRAMES) {
      $("status").textContent = "Загрузка BTCUSDT " + frame.name + " Mark Price…";
      const end = Math.floor(Date.now() / frame.ms) * frame.ms;
      const start = end - days * 86400000;
      const data = await downloadSeries(frame, start, end, (page) => {
        $("status").textContent = "BTCUSDT " + frame.name + " · обработана страница " + page + "…";
      });
      const csv = makeCsv(data.rows);
      const quarantineCsv = makeCsv(data.invalid);
      const manifest = await buildManifest(frame, start, end, data, csv);
      addResult(frame, data, manifest, csv, quarantineCsv);
      datasets.push({
        symbol: SYMBOL, interval: frame.name, price_type: "MARK_PRICE",
        expected: data.expected, received: data.rows.length, missing: data.missing,
        duplicates: data.duplicates, out_of_range: data.outOfRange, invalid_timestamps: data.invalidTimestamps, valid_count: data.valid.length, invalid_count: data.invalid.length,
        page_count: data.pageCount, start: utc(start), end: utc(end),
        csv, manifest, quarantine_csv: quarantineCsv
      });
      done += 1;
      $("progress").value = done / FRAMES.length * 100;
      $("status").textContent = "Готово наборов: " + done + " из " + FRAMES.length + ".";
    }
    $("results").hidden = false;
    lastSharePayload = { days, datasets };
    $("status").textContent = "Оба набора загружены. Формируем общую ссылку…";
    await createShare(datasets, days);
    $("status").textContent = "Загрузка завершена. Каждый CSV и Manifest доступны отдельно.";
  } catch (error) {
    $("status").textContent = "ОШИБКА: " + error.message + "\nЗагрузка остановлена. Частичные данные не считаются полным набором.";
    $("status").classList.add("bad");
    $("results").hidden = false;
  } finally { button.disabled = false; }
});
