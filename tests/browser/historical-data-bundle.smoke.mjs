import assert from "node:assert/strict";
import { createServer } from "node:http";
import { spawn } from "node:child_process";
import { mkdtemp, readFile, readdir, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { createHash } from "node:crypto";

const root = process.cwd();
const chromePath = process.env.CHROME_BIN || "google-chrome";
const startMs = Date.UTC(2026, 0, 1);
const endMs = Date.UTC(2026, 0, 2);
const dayMs = endMs - startMs;
const mime = new Map([
  [".html", "text/html; charset=utf-8"],
  [".js", "text/javascript; charset=utf-8"],
  [".mjs", "text/javascript; charset=utf-8"],
  [".css", "text/css; charset=utf-8"],
  [".json", "application/json; charset=utf-8"]
]);

function hash(bytes) {
  return createHash("sha256").update(bytes).digest("hex");
}

function decimal(value, scale = 0) {
  return (value / (10 ** scale)).toFixed(scale);
}

function candle15(index, dataType) {
  const open = dataType === "PREMIUM_INDEX_PRICE" ? -100 + index : 10000 + index * 10;
  const high = open + 2;
  const low = open - 1;
  const close = open + 1;
  if (dataType !== "LAST_PRICE") {
    return [String(startMs + index * 900000), String(open), String(high), String(low), String(close)];
  }
  return [
    String(startMs + index * 900000), String(open), String(high), String(low), String(close),
    decimal(1000 + index, 3), decimal(1000000 + index * 1000, 3)
  ];
}

function candleForHour(hourIndex, dataType) {
  const first = hourIndex * 4;
  const rows = [0, 1, 2, 3].map(offset => candle15(first + offset, dataType));
  const open = rows[0][1];
  const high = String(Math.max(...rows.map(row => Number(row[2]))));
  const low = String(Math.min(...rows.map(row => Number(row[3]))));
  const close = rows[3][4];
  const timestamp = String(startMs + hourIndex * 3600000);
  if (dataType !== "LAST_PRICE") return [timestamp, open, high, low, close];
  const baseVolume = rows.reduce((sum, row) => sum + Math.round(Number(row[5]) * 1000), 0);
  const quoteVolume = rows.reduce((sum, row) => sum + Math.round(Number(row[6]) * 1000), 0);
  return [timestamp, open, high, low, close, decimal(baseVolume, 3), decimal(quoteVolume, 3)];
}

function responseFor(url) {
  const endpoint = url.pathname.split("/").at(-1);
  const params = url.searchParams;
  let list = [];
  if (["kline", "mark-price-kline", "index-price-kline", "premium-index-price-kline"].includes(endpoint)) {
    const interval = params.get("interval");
    const is15m = interval === "15";
    const count = is15m ? 96 : 24;
    const type = endpoint === "mark-price-kline" ? "MARK_PRICE"
      : endpoint === "index-price-kline" ? "INDEX_PRICE"
      : endpoint === "premium-index-price-kline" ? "PREMIUM_INDEX_PRICE" : "LAST_PRICE";
    list = Array.from({ length: count }, (_, index) =>
      is15m ? candle15(index, type) : candleForHour(index, type)
    ).reverse();
  } else if (endpoint === "funding/history") {
    list = [0, 1, 2].map(index => ({
      fundingRateTimestamp: String(startMs + (index + 1) * 8 * 3600000),
      fundingRate: index === 1 ? "-0.0001" : "0.0001"
    })).reverse();
  } else if (endpoint === "open-interest") {
    const interval = params.get("intervalTime");
    const step = interval === "15min" ? 900000 : 3600000;
    const count = dayMs / step;
    list = Array.from({ length: count }, (_, index) => ({
      timestamp: String(startMs + index * step),
      openInterest: "123.45",
      singleOpenInterest: "12345.67"
    })).reverse();
  } else if (endpoint === "account-ratio") {
    const interval = params.get("period");
    const step = interval === "15min" ? 900000 : 3600000;
    const count = dayMs / step;
    list = Array.from({ length: count }, (_, index) => ({
      timestamp: String(startMs + index * step),
      buyRatio: "0.51",
      sellRatio: "0.49"
    })).reverse();
  } else if (endpoint === "instruments-info") {
    list = [{ symbol: "BTCUSDT", status: "Trading" }];
  } else if (endpoint === "risk-limit") {
    list = [{ symbol: "BTCUSDT", riskLimitId: 1, limit: "2000000" }];
  } else {
    throw new Error("Unexpected mocked Bybit endpoint: " + endpoint);
  }
  return {
    retCode: 0,
    retMsg: "OK",
    result: { category: "linear", list, nextPageCursor: "" },
    time: Date.now()
  };
}

const server = createServer(async (request, response) => {
  try {
    const pathname = decodeURIComponent(new URL(request.url, "http://localhost").pathname);
    const relative = pathname === "/" ? "index.html" : pathname.replace(/^\/+/, "");
    const filename = path.resolve(root, relative);
    if (!filename.startsWith(root + path.sep)) {
      response.writeHead(403).end("Forbidden");
      return;
    }
    const body = await readFile(filename);
    response.writeHead(200, {
      "content-type": mime.get(path.extname(filename)) || "application/octet-stream",
      "cache-control": "no-store"
    });
    response.end(body);
  } catch {
    response.writeHead(404).end("Not found");
  }
});

await new Promise(resolve => server.listen(0, "127.0.0.1", resolve));
const address = server.address();
const baseUrl = "http://127.0.0.1:" + address.port;
const profile = await mkdtemp(path.join(tmpdir(), "bundle-chrome-"));
const downloads = await mkdtemp(path.join(tmpdir(), "bundle-downloads-"));
const chrome = spawn(chromePath, [
  "--headless=new", "--no-sandbox", "--disable-gpu", "--disable-dev-shm-usage",
  "--remote-debugging-port=0", "--remote-allow-origins=*",
  "--user-data-dir=" + profile, "about:blank"
], { stdio: "ignore" });

let socket;
try {
  let devtoolsPort;
  const activePortPath = path.join(profile, "DevToolsActivePort");
  for (let attempt = 0; attempt < 100; attempt++) {
    try {
      const active = (await readFile(activePortPath, "utf8")).trim().split("\n");
      devtoolsPort = Number(active[0]);
      if (devtoolsPort > 0) break;
    } catch {}
    if (chrome.exitCode !== null) throw new Error("Chrome exited before DevTools became ready");
    await new Promise(resolve => setTimeout(resolve, 100));
  }
  assert.ok(devtoolsPort, "Chrome DevTools port is available");

  const targetResponse = await fetch("http://127.0.0.1:" + devtoolsPort + "/json/new?" + encodeURIComponent(baseUrl + "/tools/historical-data-bundle/"), { method: "PUT" });
  assert.equal(targetResponse.status, 200, "Chrome created a browser target");
  const target = await targetResponse.json();
  socket = new WebSocket(target.webSocketDebuggerUrl);
  await new Promise((resolve, reject) => {
    socket.addEventListener("open", resolve, { once: true });
    socket.addEventListener("error", reject, { once: true });
  });

  let nextId = 0;
  const pending = new Map();
  socket.addEventListener("message", event => {
    const message = JSON.parse(event.data);
    if (!message.id || !pending.has(message.id)) return;
    const { resolve, reject } = pending.get(message.id);
    pending.delete(message.id);
    if (message.error) reject(new Error(message.error.message));
    else resolve(message.result);
  });
  const send = (method, params = {}) => new Promise((resolve, reject) => {
    const id = ++nextId;
    pending.set(id, { resolve, reject });
    socket.send(JSON.stringify({ id, method, params }));
  });
  const evaluate = async expression => {
    const result = await send("Runtime.evaluate", {
      expression, returnByValue: true, awaitPromise: true
    });
    if (result.exceptionDetails) throw new Error(result.exceptionDetails.text || "Browser evaluation failed");
    return result.result?.value;
  };

  await send("Page.enable");
  await send("Runtime.enable");
  await send("Page.setDownloadBehavior", { behavior: "allow", downloadPath: downloads });
  const mockScript = `
    (() => {
      window.__bundleSmokeCalls = [];
      window.fetch = async (input, init = {}) => {
        const url = new URL(typeof input === "string" ? input : input.url, location.href);
        window.__bundleSmokeCalls.push({ path: url.pathname, query: Object.fromEntries(url.searchParams.entries()) });
        const endpoint = url.pathname.split("/").at(-1);
        const start = ${startMs};
        const day = ${dayMs};
        const price15 = (index, type) => {
          const open = type === "PREMIUM_INDEX_PRICE" ? -100 + index : 10000 + index * 10;
          const row = [String(start + index * 900000), String(open), String(open + 2), String(open - 1), String(open + 1)];
          if (type === "LAST_PRICE") row.push(((1000 + index) / 1000).toFixed(3), ((1000000 + index * 1000) / 1000).toFixed(3));
          return row;
        };
        let list = [];
        if (["kline", "mark-price-kline", "index-price-kline", "premium-index-price-kline"].includes(endpoint)) {
          const is15m = url.searchParams.get("interval") === "15";
          const count = is15m ? 96 : 24;
          const type = endpoint === "mark-price-kline" ? "MARK_PRICE"
            : endpoint === "index-price-kline" ? "INDEX_PRICE"
            : endpoint === "premium-index-price-kline" ? "PREMIUM_INDEX_PRICE" : "LAST_PRICE";
          list = Array.from({ length: count }, (_, index) => {
            if (is15m) return price15(index, type);
            const rows = [0,1,2,3].map(offset => price15(index * 4 + offset, type));
            const row = [String(start + index * 3600000), rows[0][1],
              String(Math.max(...rows.map(value => Number(value[2])))),
              String(Math.min(...rows.map(value => Number(value[3])))), rows[3][4]];
            if (type === "LAST_PRICE") {
              row.push(rows.reduce((sum, value) => sum + Math.round(Number(value[5]) * 1000), 0) / 1000 .toFixed?.(3));
              row[5] = (rows.reduce((sum, value) => sum + Math.round(Number(value[5]) * 1000), 0) / 1000).toFixed(3);
              row.push((rows.reduce((sum, value) => sum + Math.round(Number(value[6]) * 1000), 0) / 1000).toFixed(3));
            }
            return row;
          });
          list.reverse();
        } else if (endpoint === "funding/history") {
          list = [0,1,2].map(index => ({ fundingRateTimestamp: String(start + (index + 1) * 8 * 3600000), fundingRate: index === 1 ? "-0.0001" : "0.0001" })).reverse();
        } else if (endpoint === "open-interest" || endpoint === "account-ratio") {
          const step = (url.searchParams.get("intervalTime") || url.searchParams.get("period")) === "15min" ? 900000 : 3600000;
          list = Array.from({ length: day / step }, (_, index) => endpoint === "open-interest"
            ? { timestamp: String(start + index * step), openInterest: "123.45", singleOpenInterest: "12345.67" }
            : { timestamp: String(start + index * step), buyRatio: "0.51", sellRatio: "0.49" }).reverse();
        } else if (endpoint === "instruments-info") list = [{ symbol: "BTCUSDT", status: "Trading" }];
        else if (endpoint === "risk-limit") list = [{ symbol: "BTCUSDT", riskLimitId: 1, limit: "2000000" }];
        else throw new Error("Unexpected mocked endpoint: " + endpoint);
        return new Response(JSON.stringify({ retCode: 0, retMsg: "OK", result: { category: "linear", list, nextPageCursor: "" }, time: Date.now() }), { status: 200, headers: { "content-type": "application/json" } });
      };
    })();
  `;
  await send("Page.addScriptToEvaluateOnNewDocument", { source: mockScript });
  await send("Page.navigate", { url: baseUrl + "/tools/historical-data-bundle/" });

  const deadline = Date.now() + 15000;
  while (Date.now() < deadline) {
    const ready = await evaluate("Boolean(document.getElementById('start') && document.getElementById('startDate'))");
    if (ready) break;
    await new Promise(resolve => setTimeout(resolve, 100));
  }
  await evaluate(`(() => {
    const start = document.getElementById("startDate");
    const end = document.getElementById("endDate");
    start.value = "2026-01-01";
    end.value = "2026-01-01";
    document.getElementById("start").click();
    return true;
  })()`);

  const runDeadline = Date.now() + 45000;
  let status = "";
  while (Date.now() < runDeadline) {
    status = await evaluate("document.getElementById('status')?.textContent || ''");
    if (status.includes("ZIP и отдельные CSV/Manifest готовы.") || status.startsWith("ОШИБКА:")) break;
    await new Promise(resolve => setTimeout(resolve, 100));
  }
  assert.ok(status.includes("ZIP и отдельные CSV/Manifest готовы."), "Bundle completed in browser; status was: " + status);
  assert.match(status, /обязательных Last\/Mark панелей 15m и 1h: пройдена\./);
  assert.match(status, /Funding historical coverage: NOT VERIFIED\./);
  assert.equal(await evaluate("document.getElementById('results').hidden"), false);

  const callSummary = await evaluate("window.__bundleSmokeCalls.map(call => call.path.split('/').at(-1))");
  assert.ok(Array.isArray(callSummary) && callSummary.length >= 15, "mocked Bybit endpoints were called");
  assert.ok(callSummary.includes("kline") && callSummary.includes("mark-price-kline"));
  assert.ok(callSummary.includes("funding/history"));
  assert.ok(callSummary.includes("instruments-info") && callSummary.includes("risk-limit"));

  await evaluate("document.querySelector('#resultList button.primary')?.click()");
  let archivePath;
  const downloadDeadline = Date.now() + 15000;
  while (Date.now() < downloadDeadline) {
    const names = await readdir(downloads);
    const zip = names.find(name => name.endsWith(".zip"));
    if (zip && !names.some(name => name.endsWith(".crdownload"))) {
      archivePath = path.join(downloads, zip);
      break;
    }
    await new Promise(resolve => setTimeout(resolve, 100));
  }
  assert.ok(archivePath, "browser downloaded the generated ZIP");
  const archive = await readFile(archivePath);
  assert.equal(archive.readUInt32LE(0), 0x04034b50, "ZIP local file header is valid");

  const entries = new Map();
  let offset = 0;
  while (offset + 4 <= archive.length && archive.readUInt32LE(offset) === 0x04034b50) {
    const method = archive.readUInt16LE(offset + 8);
    const compressedSize = archive.readUInt32LE(offset + 18);
    const nameLength = archive.readUInt16LE(offset + 26);
    const extraLength = archive.readUInt16LE(offset + 28);
    assert.equal(method, 0, "ZIP uses the documented uncompressed ZIP32 format");
    const nameStart = offset + 30;
    const name = archive.subarray(nameStart, nameStart + nameLength).toString("utf8");
    const dataStart = nameStart + nameLength + extraLength;
    entries.set(name, archive.subarray(dataStart, dataStart + compressedSize));
    offset = dataStart + compressedSize;
  }
  assert.ok(entries.size >= 29, "ZIP contains datasets, manifests, snapshots and bundle manifest");
  const bundleManifestEntry = [...entries.entries()].find(([name]) => name.endsWith("_historical_bundle_manifest.json"));
  assert.ok(bundleManifestEntry, "bundle manifest exists in ZIP");
  const bundleManifest = JSON.parse(bundleManifestEntry[1].toString("utf8"));
  assert.equal(bundleManifest.dataset_count, 13);
  assert.equal(bundleManifest.datasets.length, 13);
  assert.equal(bundleManifest.dataset_panel_audits.length, 2);
  assert.ok(bundleManifest.dataset_panel_audits.every(panel => panel.complete === true));
  assert.equal(bundleManifest.funding_coverage.status, "unverified");
  assert.equal(bundleManifest.funding_coverage.event_count, 3);
  assert.equal(bundleManifest.funding_coverage.integrity_valid, true);
  assert.equal(bundleManifest.funding_coverage.historical_coverage_verified, false);
  assert.ok(bundleManifest.quality_warnings.some(item => item.code === "funding_historical_coverage_unverified"));

  for (const file of bundleManifest.files) {
    const bytes = entries.get(file.filename);
    assert.ok(bytes, "manifest-listed file exists in ZIP: " + file.filename);
    assert.equal(hash(bytes), file.sha256, "bundle SHA-256 matches exact ZIP entry bytes: " + file.filename);
  }
  for (const dataset of bundleManifest.datasets) {
    const manifestName = [...entries.keys()].find(name => name.endsWith("_" + dataset.data_type.toLowerCase() + "_" + (dataset.interval ?? "funding") + "-manifest.json"));
    assert.ok(manifestName, "individual manifest exists for " + dataset.data_type + " " + dataset.interval);
    const manifest = JSON.parse(entries.get(manifestName).toString("utf8"));
    const csvName = manifestName.replace("-manifest.json", ".csv");
    assert.ok(entries.has(csvName), "CSV exists for " + manifestName);
    assert.equal(hash(entries.get(csvName)), manifest.csv_sha256, "dataset SHA-256 matches exact CSV bytes");
  }
  console.log("Browser smoke passed: 13 datasets, 2 complete candle panels, Funding explicitly unverified, ZIP entries and SHA-256 verified.");
} finally {
  try { socket?.close(); } catch {}
  chrome.kill("SIGTERM");
  server.close();
  await rm(profile, { recursive: true, force: true });
  await rm(downloads, { recursive: true, force: true });
}
