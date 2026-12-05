/* Version: 1.0.0 */
/* Updated: 2026-12-05 */

"use strict";

const API = "https://api.bybit.com/v5/market/kline";
const SHARE_API = "https://ai-sistem-treader-share.shkeltinsh-b-r.workers.dev/api/share";
const SYMBOLS = ["BTCUSDT", "ETHUSDT", "SOLUSDT"];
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
  const text = String(value);
  return /[",\n\r]/.test(text) ? '"' + text.replace(/"/g, '""') + '"' : text;
}

function makeCsv(rows) {
  const columns = ["timestamp", "timestamp_ms", "symbol", "interval", "open", "high", "low", "close", "base_volume", "quote_volume", "ohlc_valid", "quality_status"];
  return [columns.join(","), ...rows.map((row) => columns.map((column) => csvEscape(row[column])).join(","))].join("\r\n");
}

function download(name, content) {
  const blob = new Blob(["\uFEFF", content], { type: "text/csv;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = name;
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
  setTimeout(() => URL.revokeObjectURL(url), 60000);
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
      if (attempt < 3) {
        await sleep(700 * (attempt + 1));
        continue;
      }
    }
    if (!response.ok) {
      const body = (await response.text()).slice(0, 350);
      throw new Error("HTTP " + response.status + ": " + body);
    }
    const data = await response.json();
    if (data.retCode !== 0) throw new Error("Bybit retCode " + data.retCode + ": " + data.retMsg);
    if (!data.result || !Array.isArray(data.result.list)) throw new Error("Неожиданный формат ответа Bybit");
    return data.result.list;
  }
  throw new Error("Превышено число повторных запросов");
}

function normalize(row, symbol, frame) {
  if (!Array.isArray(row) || row.length < 7) throw new Error("Некорректная структура свечи");
  const timestamp = Number(row[0]);
  const values = row.slice(1, 7).map(Number);
  if (!Number.isSafeInteger(timestamp) || !values.every(Number.isFinite)) throw new Error("Некорректные числовые поля свечи");
  const [open, high, low, close, baseVolume, quoteVolume] = values;
  const aligned = timestamp % frame.ms === 0;
  const ohlcValid = high >= Math.max(open, close) && low <= Math.min(open, close) && high >= low;
  const valid = ohlcValid && baseVolume >= 0 && quoteVolume >= 0 && aligned;
  return {
    timestamp: utc(timestamp),
    timestamp_ms: timestamp,
    symbol,
    interval: frame.name,
    open: row[1],
    high: row[2],
    low: row[3],
    close: row[4],
    base_volume: row[5],
    quote_volume: row[6],
    ohlc_valid: String(ohlcValid).toLowerCase(),
    quality_status: valid ? "valid" : "invalid",
    _valid: valid
  };
}

async function downloadSeries(symbol, frame, start, end, onPage) {
  const collected = new Map();
  let cursor = end - 1;
  let pageCount = 0;
  let previousOldest = null;
  let duplicates = 0;

  while (cursor >= start) {
    const list = await getPage({
      category: "linear",
      symbol,
      interval: frame.api,
      start: String(start),
      end: String(cursor),
      limit: "1000"
    });
    pageCount += 1;
    onPage(pageCount);
    if (!list.length) break;

    let oldest = Infinity;
    for (const raw of list) {
      const timestamp = Number(raw[0]);
      if (Number.isFinite(timestamp) && timestamp < oldest) oldest = timestamp;
      if (timestamp >= start && timestamp < end) {
        if (collected.has(timestamp)) duplicates += 1;
        else collected.set(timestamp, normalize(raw, symbol, frame));
      }
    }

    if (!Number.isFinite(oldest) || oldest <= start) break;
    if (previousOldest !== null && oldest >= previousOldest) throw new Error("Пагинация не продвигается назад по времени");
    previousOldest = oldest;
    cursor = oldest - 1;
    if (cursor >= start) await sleep(350);
  }

  const rows = [...collected.values()].sort((a, b) => a.timestamp_ms - b.timestamp_ms);
  const valid = rows.filter((row) => row._valid).map(({ _valid, ...row }) => row);
  const invalid = rows.filter((row) => !row._valid).map(({ _valid, ...row }) => row);
  const expected = Math.floor((end - start) / frame.ms);
  const present = new Set(rows.map((row) => row.timestamp_ms));
  const missingTimestamps = [];
  for (let timestamp = start; timestamp < end; timestamp += frame.ms) {
    if (!present.has(timestamp)) missingTimestamps.push(timestamp);
  }
  return {
    rows,
    valid,
    invalid,
    expected,
    missing: missingTimestamps.length,
    missingTimestamps,
    duplicates,
    pageCount
  };
}

function addResult(symbol, frame, data) {
  const wrapper = document.createElement("div");
  wrapper.className = "result";
  const title = document.createElement("h3");
  title.textContent = symbol + " · " + frame.name;
  wrapper.appendChild(title);

  const summary = document.createElement("p");
  summary.className = "note";
  summary.textContent = "Получено: " + data.rows.length + " / " + data.expected +
    " · пропусков: " + data.missing + " · невалидных: " + data.invalid.length +
    " · дублей: " + data.duplicates + " · страниц: " + data.pageCount;
  wrapper.appendChild(summary);

  const actions = document.createElement("div");
  actions.className = "actions";
  const cleanButton = document.createElement("button");
  cleanButton.textContent = "Скачать CSV (valid)";
  cleanButton.disabled = !data.valid.length;
  cleanButton.addEventListener("click", () => download(symbol + "_" + frame.name + ".csv", makeCsv(data.valid)));
  actions.appendChild(cleanButton);

  if (data.invalid.length) {
    const quarantineButton = document.createElement("button");
    quarantineButton.textContent = "Скачать quarantine";
    quarantineButton.addEventListener("click", () => download(symbol + "_" + frame.name + "_quarantine.csv", makeCsv(data.invalid)));
    actions.appendChild(quarantineButton);
  }
  wrapper.appendChild(actions);

  if (data.missing || data.invalid.length || data.duplicates) {
    const warning = document.createElement("p");
    warning.className = "note warn";
    warning.textContent = "Набор неполный или содержит строки для проверки. Не считай его готовым для бэктеста до выяснения причин.";
    wrapper.appendChild(warning);
  }
  $("resultList").appendChild(wrapper);
}

async function createShare(datasets, days) {
  const panel = $("sharePanel");
  panel.hidden = false;
  $("shareStatus").textContent = "Отправляем шесть наборов в хранилище…";
  $("shareStatus").className = "note";
  $("retryShare").disabled = true;
  try {
    const payload = {
      schema_version: 1,
      source: "Bybit V5 public linear market API",
      days,
      generated_at: new Date().toISOString(),
      datasets
    };
    const response = await fetch(SHARE_API, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload)
    });
    let result;
    try {
      result = await response.json();
    } catch {
      throw new Error("Сервис вернул некорректный ответ (HTTP " + response.status + ")");
    }
    if (!response.ok || !result.ok) throw new Error(result.error || ("HTTP " + response.status));
    $("shareUrl").value = result.url;
    $("shareStatus").textContent = "Общая ссылка готова. Срок действия — 30 дней.";
    $("shareStatus").className = "note good";
  } catch (error) {
    $("shareStatus").textContent = "Не удалось создать ссылку: " + error.message + ". Проверь интернет и нажми «Повторить отправку».";
    $("shareStatus").className = "note bad";
  } finally {
    $("retryShare").disabled = false;
  }
}

$("copyShare").addEventListener("click", async () => {
  const input = $("shareUrl");
  if (!input.value) {
    $("shareStatus").textContent = "Сначала сформируй общую ссылку.";
    return;
  }
  try {
    await navigator.clipboard.writeText(input.value);
    $("shareStatus").textContent = "Ссылка скопирована. Отправь её в чат для анализа.";
  } catch {
    input.focus();
    input.select();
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
  $("bar").style.width = "0%";
  $("status").classList.remove("bad");

  const days = Number($("days").value);
  const total = SYMBOLS.length * FRAMES.length;
  let done = 0;
  const datasets = [];
  try {
    for (const symbol of SYMBOLS) {
      for (const frame of FRAMES) {
        $("status").textContent = "Загрузка " + symbol + " " + frame.name + "…";
        const end = Math.floor(Date.now() / frame.ms) * frame.ms;
        const start = end - days * 86400000;
        const data = await downloadSeries(symbol, frame, start, end, () => {
          $("status").textContent = "Загрузка " + symbol + " " + frame.name + " · страницы обрабатываются…";
        });
        addResult(symbol, frame, data);
        datasets.push({
          symbol,
          interval: frame.name,
          expected: data.expected,
          received: data.rows.length,
          missing: data.missing,
          duplicates: data.duplicates,
          valid_count: data.valid.length,
          invalid_count: data.invalid.length,
          page_count: data.pageCount,
          start: utc(start),
          end: utc(end),
          csv: makeCsv(data.rows),
          quarantine_csv: data.invalid.length ? makeCsv(data.invalid) : ""
        });
        done += 1;
        $("bar").style.width = (done / total * 100) + "%";
        $("status").textContent = "Готово наборов: " + done + " из " + total + ".";
        await sleep(350);
      }
    }
    $("results").hidden = false;
    lastSharePayload = { days, datasets };
    $("status").textContent = "Все шесть наборов загружены. Формируем общую ссылку…";
    await createShare(datasets, days);
    $("status").textContent = "Загрузка завершена. Каждый результат можно скачать отдельно; общая ссылка находится выше.";
  } catch (error) {
    $("status").textContent = "ОШИБКА: " + error.message + "\nЗагрузка остановлена. Не используй частичные результаты как полный датасет.";
    $("status").classList.add("bad");
    $("results").hidden = false;
  } finally {
    button.disabled = false;
  }
});