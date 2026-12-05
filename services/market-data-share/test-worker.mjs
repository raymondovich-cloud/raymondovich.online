import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
const source = await readFile(new URL("./worker.js", import.meta.url), "utf8");
const moduleUrl = "data:text/javascript;base64," + Buffer.from(source).toString("base64");
const { default: worker } = await import(moduleUrl);

function createEnv() {
  const values = new Map();
  return {
    SHARES: {
      async put(key, value) { values.set(key, value); },
      async get(key) { return values.get(key) ?? null; }
    }
  };
}

async function markDataset(interval) {
  const csv = "timestamp,timestamp_ms,symbol,interval,price_type,open,high,low,close,ohlc_valid,quality_status\\n";
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(csv));
  const hash = [...new Uint8Array(digest)].map((byte) => byte.toString(16).padStart(2, "0")).join("");
  return {
    symbol: "BTCUSDT", interval, price_type: "MARK_PRICE",
    expected: 1, received: 1, missing: 0, duplicates: 0, out_of_range: 0, invalid_timestamps: 0,
    valid_count: 1, invalid_count: 0, page_count: 1,
    start: "2026-01-01T00:00:00Z", end: "2026-01-01T00:15:00Z",
    csv, manifest: { price_type: "MARK_PRICE", csv_sha256: hash }, quarantine_csv: ""
  };
}

test("Mark Price route stores and returns exactly two BTCUSDT datasets", async () => {
  const env = createEnv();
  const body = {
    schema_version: 1, price_type: "MARK_PRICE", days: 7,
    datasets: await Promise.all([markDataset("15m"), markDataset("1h")])
  };
  const response = await worker.fetch(new Request("https://share.example/api/share/mark-price", {
    method: "POST",
    headers: { Origin: "https://raymondovich.online", "Content-Type": "application/json" },
    body: JSON.stringify(body)
  }), env);
  assert.equal(response.status, 201);
  const created = await response.json();
  assert.equal(created.ok, true);
  assert.match(created.url, /\/share\/[0-9a-f-]{36}$/);

  const read = await worker.fetch(new Request(created.url, {
    headers: { Origin: "https://raymondovich.online" }
  }), env);
  assert.equal(read.status, 200);
  const record = await read.json();
  assert.equal(record.price_type, "MARK_PRICE");
  assert.equal(record.datasets.length, 2);
  assert.deepEqual(record.datasets.map((item) => item.interval).sort(), ["15m", "1h"]);
});

test("Mark Price route rejects incomplete and duplicate dataset matrices", async () => {
  const env = createEnv();
  for (const datasets of [[await markDataset("15m")], await Promise.all([markDataset("15m"), markDataset("15m")])]) {
    const response = await worker.fetch(new Request("https://share.example/api/share/mark-price", {
      method: "POST",
      headers: { Origin: "https://raymondovich.online", "Content-Type": "application/json" },
      body: JSON.stringify({ price_type: "MARK_PRICE", datasets })
    }), env);
    assert.equal(response.status, 400);
  }
});

test("www origin remains allowed for existing site compatibility", async () => {
  const response = await worker.fetch(new Request("https://share.example/health", {
    headers: { Origin: "https://www.raymondovich.online" }
  }), createEnv());
  assert.equal(response.status, 200);
  assert.equal(response.headers.get("Access-Control-Allow-Origin"), "https://www.raymondovich.online");
});

test("Mark Price route rejects unapproved origins", async () => {
  const response = await worker.fetch(new Request("https://share.example/api/share/mark-price", {
    method: "POST",
    headers: { Origin: "https://attacker.example", "Content-Type": "application/json" },
    body: JSON.stringify({ price_type: "MARK_PRICE", datasets: await Promise.all([markDataset("15m"), markDataset("1h")]) })
  }), createEnv());
  assert.equal(response.status, 403);
});

test("legacy six-dataset Last Price share route remains available", async () => {
  const env = createEnv();
  const symbols = ["BTCUSDT", "ETHUSDT", "SOLUSDT"];
  const datasets = symbols.flatMap((symbol) => ["15m", "1h"].map((interval) => ({
    symbol, interval, expected: 1, received: 1, missing: 0, duplicates: 0,
    valid_count: 1, invalid_count: 0, page_count: 1,
    start: "2026-01-01T00:00:00Z", end: "2026-01-01T00:15:00Z",
    csv: "timestamp,open,high,low,close\n"
  })));
  const response = await worker.fetch(new Request("https://share.example/api/share", {
    method: "POST",
    headers: { Origin: "https://raymondovich.online", "Content-Type": "application/json" },
    body: JSON.stringify({ datasets })
  }), env);
  assert.equal(response.status, 201);
  const created = await response.json();
  const read = await worker.fetch(new Request(created.url), env);
  const record = await read.json();
  assert.equal(record.datasets.length, 6);
  assert.equal(record.schema_version, 1);
});

test("historical bundle route stores five validated datasets and returns the package", async () => {
  const env = createEnv();
  const specs = [["LAST_PRICE","15m"],["LAST_PRICE","1h"],["MARK_PRICE","15m"],["MARK_PRICE","1h"],["FUNDING_RATE","funding"]];
  const datasets = await Promise.all(specs.map(async ([price_type, interval]) => {
    const csv = "timestamp,timestamp_ms,symbol\\n";
    const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(csv));
    const hash = [...new Uint8Array(digest)].map(x => x.toString(16).padStart(2,"0")).join("");
    return { symbol:"BTCUSDT", interval, price_type, received:0, csv, manifest:{symbol:"BTCUSDT",price_type,csv_sha256:hash} };
  }));
  const response = await worker.fetch(new Request("https://share.example/api/share/history-bundle", {
    method:"POST", headers:{Origin:"https://raymondovich.online","Content-Type":"application/json"},
    body:JSON.stringify({schema_version:1,days:7,datasets})
  }),env);
  assert.equal(response.status,201);
  const created=await response.json();
  const read=await worker.fetch(new Request(created.url),env);
  const record=await read.json();
  assert.equal(record.schema_version,3);
  assert.equal(record.datasets.length,5);
});
test("historical bundle route rejects a mismatched CSV hash", async () => {
  const specs = [["LAST_PRICE","15m"],["LAST_PRICE","1h"],["MARK_PRICE","15m"],["MARK_PRICE","1h"],["FUNDING_RATE","funding"]];
  const datasets = specs.map(([price_type,interval])=>({symbol:"BTCUSDT",interval,price_type,csv:"bad",manifest:{symbol:"BTCUSDT",price_type,csv_sha256:"0".repeat(64)}}));
  const response=await worker.fetch(new Request("https://share.example/api/share/history-bundle",{method:"POST",headers:{Origin:"https://raymondovich.online","Content-Type":"application/json"},body:JSON.stringify({schema_version:1,datasets})}),createEnv());
  assert.equal(response.status,400);
});
