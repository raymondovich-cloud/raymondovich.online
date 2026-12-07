import test from "node:test";
import assert from "node:assert/strict";
import { auditLegacyBundlePanels, summarizeFundingCoverage } from "./panel-adapter.mjs";

const startMs = Date.parse("2026-01-01T00:00:00.000Z");
const endMs = startMs + 3600000;
const iso = value => new Date(value).toISOString();

function item(dataType, interval, overrides = {}) {
  const step = interval === "1h" ? 3600000 : 900000;
  const count = (endMs - startMs) / step;
  const rows = Array.from({ length: count }, (_, index) => ({ timestamp_ms: startMs + index * step }));
  return {
    rows,
    manifest: {
      exchange: "Bybit",
      market_type: "linear",
      symbol: "BTCUSDT",
      data_type: dataType,
      interval,
      requested_start: iso(startMs),
      requested_end: iso(endMs),
      row_count: rows.length,
      quality: {
        expected: rows.length, received: rows.length, missing: 0,
        duplicates: 0, invalid: 0, out_of_range: 0, complete: true
      },
      ...overrides
    }
  };
}

const frames = [{ name: "15m", ms: 900000 }, { name: "1h", ms: 3600000 }];
const requiredDataTypes = ["LAST_PRICE", "MARK_PRICE"];

test("legacy adapter audits candle families per interval and excludes event streams", () => {
  const funding = item("FUNDING_RATE", null, {
    quality: {
      received: 1, duplicates: 0, invalid: 0, out_of_range: 0,
      complete: false, integrity_valid: true
    },
    row_count: 1
  });
  funding.rows = [{ timestamp_ms: startMs + 100 }];
  const items = [
    item("LAST_PRICE", "15m"),
    item("MARK_PRICE", "15m"),
    item("INDEX_PRICE", "15m", { quality: { received: 2, duplicates: 0, invalid: 0, out_of_range: 0, complete: false } }),
    item("LAST_PRICE", "1h"),
    item("MARK_PRICE", "1h"),
    funding
  ];
  const result = auditLegacyBundlePanels({
    items, frames, exchange: "Bybit", marketType: "linear", symbol: "BTCUSDT",
    startMs, endMs, requiredDataTypes
  });

  assert.equal(result.length, 2);
  assert.ok(result.every(panel => panel.complete));
  assert.deepEqual(result.map(panel => panel.interval), ["15m", "1h"]);
  assert.deepEqual(result[0].datasets.map(dataset => dataset.data_type), ["LAST_PRICE", "MARK_PRICE", "INDEX_PRICE"]);
  assert.equal(result[0].optional_failures.length, 1);
  assert.equal(result[0].datasets.some(dataset => dataset.data_type === "FUNDING_RATE"), false);
});

test("legacy adapter fails the candle panel when a required family is absent", () => {
  const result = auditLegacyBundlePanels({
    items: [item("LAST_PRICE", "15m")],
    frames: [frames[0]],
    exchange: "Bybit", marketType: "linear", symbol: "BTCUSDT",
    startMs, endMs, requiredDataTypes
  });
  assert.equal(result[0].complete, false);
  assert.ok(result[0].failures.some(failure =>
    failure.key === "BTCUSDT/MARK_PRICE/15m" && failure.reason === "required_dataset_missing"
  ));
});

test("legacy adapter rejects malformed frame configuration", () => {
  const base = {
    items: [], frames, exchange: "Bybit", marketType: "linear", symbol: "BTCUSDT",
    startMs, endMs, requiredDataTypes
  };
  assert.throws(() => auditLegacyBundlePanels({ ...base, frames: [] }), /non-empty/);
  assert.throws(() => auditLegacyBundlePanels({ ...base, frames: [{ name: "15m", ms: 0 }] }), /positive/);
});

test("Funding integrity never implies historical coverage without explicit evidence", () => {
  const item = {
    rows: [{ timestamp_ms: startMs + 100 }],
    manifest: { quality: { complete: false, integrity_valid: true } }
  };
  assert.deepEqual(summarizeFundingCoverage(item), {
    status: "unverified",
    event_count: 1,
    integrity_valid: true,
    historical_coverage_verified: false,
    reason: "funding_historical_coverage_unverified"
  });
});

test("Funding coverage summary distinguishes missing and empty event datasets", () => {
  assert.equal(summarizeFundingCoverage(null).status, "missing");
  const empty = {
    rows: [],
    manifest: { quality: { complete: false, integrity_valid: true } }
  };
  assert.equal(summarizeFundingCoverage(empty).event_count, 0);
  assert.equal(summarizeFundingCoverage(empty).status, "unverified");
});
