import test from "node:test";
import assert from "node:assert/strict";
import { auditDatasetPanel } from "./panel.mjs";

const startMs = Date.parse("2026-01-01T00:00:00.000Z");
const endMs = startMs + 3 * 900000;
const iso = value => new Date(value).toISOString();

function dataset({ symbol = "BTCUSDT", dataType = "LAST_PRICE", exchange = "Bybit",
  marketType = "linear", interval = "15m", timestamps = [startMs, startMs + 900000, startMs + 1800000],
  quality = {}, coverageEvidence } = {}) {
  const event = dataType === "FUNDING_RATE";
  const rows = timestamps.map(timestamp_ms => ({ timestamp_ms }));
  return {
    rows,
    ...(coverageEvidence ? { coverageEvidence } : {}),
    manifest: {
      exchange, market_type: marketType, symbol, data_type: dataType,
      interval: event ? null : interval,
      row_count: rows.length,
      requested_start: iso(startMs), requested_end: iso(endMs),
      quality: event
        ? { complete: false, received: rows.length, duplicates: 0, invalid: 0, out_of_range: 0, integrity_valid: true, ...quality }
        : { complete: true, expected: 3, received: rows.length, missing: 0, duplicates: 0, invalid: 0, out_of_range: 0, ...quality }
    }
  };
}

const baseOptions = {
  exchange: "Bybit", marketType: "linear", symbols: ["BTCUSDT", "ETHUSDT"],
  startMs, endMs, interval: "15m", stepMs: 900000,
  requiredDataTypes: ["LAST_PRICE", "MARK_PRICE"]
};

test("panel accepts complete equal-range datasets for every symbol and required family", () => {
  const result = auditDatasetPanel({
    ...baseOptions,
    datasets: [
      dataset({ dataType: "LAST_PRICE" }),
      dataset({ dataType: "MARK_PRICE" }),
      dataset({ symbol: "ETHUSDT", dataType: "LAST_PRICE" }),
      dataset({ symbol: "ETHUSDT", dataType: "MARK_PRICE" })
    ]
  });
  assert.equal(result.complete, true);
  assert.equal(result.required_dataset_count, 4);
  assert.equal(result.failures.length, 0);
  assert.equal(result.cross_symbol_alignment.length, 2);
  assert.ok(result.cross_symbol_alignment.every(item => item.aligned));
  assert.deepEqual(result.candle_coverage_intersection, {
    expected_dataset_count: 4, included_dataset_count: 4, common_timestamp_count: 3,
    segments: [{ start_ms: startMs, end_exclusive_ms: endMs, timestamp_count: 3 }],
    full_requested_range: true
  });
});

test("panel rejects gaps, duplicates and invalid dataset identity", () => {
  const result = auditDatasetPanel({
    ...baseOptions,
    datasets: [
      dataset({ dataType: "LAST_PRICE", timestamps: [startMs, startMs + 1800000] }),
      dataset({ dataType: "MARK_PRICE", quality: { duplicates: 1 } }),
      dataset({ symbol: "ETHUSDT", dataType: "LAST_PRICE" }),
      dataset({ symbol: "ETHUSDT", dataType: "MARK_PRICE", exchange: "Binance" })
    ]
  });
  assert.equal(result.complete, false);
  assert.ok(result.failures.some(item => item.reasons?.includes("missing_candles")));
  assert.ok(result.failures.some(item => item.reasons?.includes("duplicates_present")));
  assert.ok(result.failures.some(item => item.reasons?.includes("exchange_mismatch")));
  assert.equal(result.candle_coverage_intersection.common_timestamp_count, 2);
  assert.equal(result.candle_coverage_intersection.segments.length, 2);
  assert.equal(result.candle_coverage_intersection.full_requested_range, false);
});

test("panel rejects different requested periods and non-aligned symbol grids", () => {
  const changedRange = dataset({ symbol: "ETHUSDT", dataType: "MARK_PRICE" });
  changedRange.manifest.requested_end = iso(endMs + 900000);
  const shiftedGrid = dataset({ symbol: "ETHUSDT", dataType: "LAST_PRICE", timestamps: [startMs, startMs + 900001, startMs + 1800000] });
  const result = auditDatasetPanel({
    ...baseOptions,
    datasets: [
      dataset({ dataType: "LAST_PRICE" }), dataset({ dataType: "MARK_PRICE" }),
      shiftedGrid, changedRange
    ]
  });
  assert.equal(result.complete, false);
  assert.ok(result.failures.some(item => item.reasons?.includes("requested_range_mismatch")));
  assert.ok(result.failures.some(item => item.reason === "cross_symbol_grid_mismatch"));
});

test("Funding event integrity does not imply historical coverage or completeness", () => {
  const funding = dataset({
    dataType: "FUNDING_RATE", timestamps: [startMs + 500000],
    quality: { complete: true, integrity_valid: true }
  });
  const result = auditDatasetPanel({
    ...baseOptions, requiredDataTypes: ["LAST_PRICE", "FUNDING_RATE"], eventDataTypes: ["FUNDING_RATE"],
    datasets: [dataset({ dataType: "LAST_PRICE" }), dataset({ symbol: "ETHUSDT", dataType: "LAST_PRICE" }),
      funding, dataset({ symbol: "ETHUSDT", dataType: "FUNDING_RATE" })]
  });
  assert.equal(result.complete, false);
  assert.ok(result.failures.some(item => item.reasons?.includes("event_historical_coverage_unverified")));
});

test("Funding can only pass with explicit schedule and full-range coverage evidence", () => {
  const evidence = {
    status: "verified", eventScheduleVerified: true,
    startMs, endMs, method: "provider-documented event pagination and historical schedule evidence"
  };
  const funding1 = dataset({ dataType: "FUNDING_RATE", timestamps: [startMs + 100, startMs + 800000], coverageEvidence: evidence,
    quality: { complete: true, integrity_valid: true } });
  const funding2 = dataset({ symbol: "ETHUSDT", dataType: "FUNDING_RATE", timestamps: [startMs + 200, startMs + 850000],
    coverageEvidence: evidence, quality: { complete: true, integrity_valid: true } });
  const result = auditDatasetPanel({
    ...baseOptions, requiredDataTypes: ["LAST_PRICE", "FUNDING_RATE"], eventDataTypes: ["FUNDING_RATE"],
    datasets: [dataset({ dataType: "LAST_PRICE" }), dataset({ symbol: "ETHUSDT", dataType: "LAST_PRICE" }), funding1, funding2]
  });
  assert.equal(result.complete, true);
  assert.equal(result.event_coverage_verified, true);
});

test("panel keeps optional dataset failures separate from required completion", () => {
  const result = auditDatasetPanel({
    ...baseOptions,
    datasets: [
      dataset({ dataType: "LAST_PRICE" }), dataset({ dataType: "MARK_PRICE" }),
      dataset({ symbol: "ETHUSDT", dataType: "LAST_PRICE" }), dataset({ symbol: "ETHUSDT", dataType: "MARK_PRICE" }),
      dataset({ dataType: "OPEN_INTEREST", interval: "1h", quality: { complete: false } })
    ]
  });
  assert.equal(result.complete, true);
  assert.equal(result.optional_failures.length, 1);
});

test("panel rejects malformed scope, duplicate keys and event timestamps outside range", () => {
  assert.throws(() => auditDatasetPanel({ ...baseOptions, symbols: ["BTCUSDT", "BTCUSDT"], datasets: [] }), /unique/);
  const duplicated = dataset({ dataType: "LAST_PRICE" });
  const result = auditDatasetPanel({
    ...baseOptions,
    datasets: [duplicated, duplicated, dataset({ dataType: "MARK_PRICE" }),
      dataset({ symbol: "ETHUSDT", dataType: "LAST_PRICE" }), dataset({ symbol: "ETHUSDT", dataType: "MARK_PRICE" })]
  });
  assert.equal(result.complete, false);
  assert.ok(result.failures.some(item => item.reason === "duplicate_dataset"));
});

test("empty Funding stream cannot pass as a complete required event family", () => {
  const evidence = {
    status: "verified", eventScheduleVerified: true,
    startMs, endMs, method: "documented schedule and full-range provider response"
  };
  const result = auditDatasetPanel({
    ...baseOptions, requiredDataTypes: ["LAST_PRICE", "FUNDING_RATE"], eventDataTypes: ["FUNDING_RATE"],
    datasets: [
      dataset({ dataType: "LAST_PRICE" }), dataset({ symbol: "ETHUSDT", dataType: "LAST_PRICE" }),
      dataset({ dataType: "FUNDING_RATE", timestamps: [], coverageEvidence: evidence,
        quality: { complete: true, integrity_valid: true } }),
      dataset({ symbol: "ETHUSDT", dataType: "FUNDING_RATE", timestamps: [], coverageEvidence: evidence,
        quality: { complete: true, integrity_valid: true } })
    ]
  });
  assert.equal(result.complete, false);
  assert.equal(result.failures.filter(item => item.reasons?.includes("event_stream_empty")).length, 2);
});

test("panel rejects an absent required symbol and family combination", () => {
  const result = auditDatasetPanel({
    ...baseOptions,
    datasets: [
      dataset({ dataType: "LAST_PRICE" }),
      dataset({ dataType: "MARK_PRICE" }),
      dataset({ symbol: "ETHUSDT", dataType: "LAST_PRICE" })
    ]
  });
  assert.equal(result.complete, false);
  assert.ok(result.failures.some(item =>
    item.key === "ETHUSDT/MARK_PRICE/15m" && item.reason === "required_dataset_missing"
  ));
});

test("panel validates manifest row counts and received counts against actual rows", () => {
  const malformed = dataset({ dataType: "LAST_PRICE" });
  malformed.manifest.row_count = 99;
  malformed.manifest.quality.received = 88;
  const result = auditDatasetPanel({
    ...baseOptions,
    datasets: [malformed, dataset({ dataType: "MARK_PRICE" }),
      dataset({ symbol: "ETHUSDT", dataType: "LAST_PRICE" }),
      dataset({ symbol: "ETHUSDT", dataType: "MARK_PRICE" })]
  });
  assert.equal(result.complete, false);
  assert.ok(result.failures.some(item => item.reasons?.includes("manifest_row_count_mismatch")));
  assert.ok(result.failures.some(item => item.reasons?.includes("manifest_received_count_mismatch")));
});

test("duplicate optional dataset is isolated from required panel completion", () => {
  const optional = dataset({ dataType: "OPEN_INTEREST", interval: "15m" });
  const result = auditDatasetPanel({
    ...baseOptions,
    datasets: [dataset({ dataType: "LAST_PRICE" }), dataset({ dataType: "MARK_PRICE" }),
      dataset({ symbol: "ETHUSDT", dataType: "LAST_PRICE" }), dataset({ symbol: "ETHUSDT", dataType: "MARK_PRICE" }),
      optional, optional]
  });
  assert.equal(result.complete, true);
  assert.equal(result.optional_failures.length, 1);
  assert.equal(result.optional_failures[0].reason, "duplicate_dataset");
});

test("optional Funding is audited as an event stream without blocking candle families", () => {
  const result = auditDatasetPanel({
    ...baseOptions,
    eventDataTypes: ["FUNDING_RATE"],
    datasets: [
      dataset({ dataType: "LAST_PRICE" }), dataset({ dataType: "MARK_PRICE" }),
      dataset({ symbol: "ETHUSDT", dataType: "LAST_PRICE" }),
      dataset({ symbol: "ETHUSDT", dataType: "MARK_PRICE" }),
      dataset({ dataType: "FUNDING_RATE", timestamps: [startMs + 500000] })
    ]
  });
  assert.equal(result.complete, true);
  assert.equal(result.event_coverage_requires_independent_evidence, true);
  assert.equal(result.event_coverage_verified, null);
  assert.ok(result.optional_failures.some(item => item.reasons?.includes("event_historical_coverage_unverified")));
});

test("optional Funding family does not report required-event coverage as failed", () => {
  const funding = dataset({
    dataType: "FUNDING_RATE", timestamps: [startMs + 100],
    quality: { complete: false, integrity_valid: true }
  });
  const result = auditDatasetPanel({
    ...baseOptions, eventDataTypes: ["FUNDING_RATE"],
    datasets: [
      dataset({ dataType: "LAST_PRICE" }), dataset({ dataType: "MARK_PRICE" }),
      dataset({ symbol: "ETHUSDT", dataType: "LAST_PRICE" }),
      dataset({ symbol: "ETHUSDT", dataType: "MARK_PRICE" }), funding
    ]
  });
  assert.equal(result.complete, true);
  assert.equal(result.event_coverage_verified, null);
  assert.ok(result.optional_failures.some(item => item.reasons?.includes("event_historical_coverage_unverified")));
});


test("panel accepts equivalent canonical UTC ranges with or without zero milliseconds", () => {
  const datasets = [
    dataset({ dataType: "LAST_PRICE" }),
    dataset({ dataType: "MARK_PRICE" }),
    dataset({ symbol: "ETHUSDT", dataType: "LAST_PRICE" }),
    dataset({ symbol: "ETHUSDT", dataType: "MARK_PRICE" })
  ];
  for (const item of datasets) {
    item.manifest.requested_start = iso(startMs).replace(".000Z", "Z");
    item.manifest.requested_end = iso(endMs).replace(".000Z", "Z");
  }
  const result = auditDatasetPanel({ ...baseOptions, datasets });
  assert.equal(result.complete, true);
  assert.equal(result.failures.length, 0);
});

test("panel rejects UTC range strings with timezone offsets", () => {
  const changed = dataset({ dataType: "MARK_PRICE" });
  changed.manifest.requested_start = iso(startMs).replace("Z", "+00:00");
  const result = auditDatasetPanel({
    ...baseOptions,
    datasets: [
      dataset({ dataType: "LAST_PRICE" }),
      changed,
      dataset({ symbol: "ETHUSDT", dataType: "LAST_PRICE" }),
      dataset({ symbol: "ETHUSDT", dataType: "MARK_PRICE" })
    ]
  });
  assert.equal(result.complete, false);
  assert.ok(result.failures.some(item => item.reasons?.includes("requested_range_mismatch")));
});

test("panel treats UTC ISO timestamps with omitted zero milliseconds as the same range", () => {
  const datasets = [
    dataset({ dataType: "LAST_PRICE" }),
    dataset({ dataType: "MARK_PRICE" }),
    dataset({ symbol: "ETHUSDT", dataType: "LAST_PRICE" }),
    dataset({ symbol: "ETHUSDT", dataType: "MARK_PRICE" })
  ];
  for (const item of datasets) {
    item.manifest.requested_start = new Date(startMs).toISOString().replace(".000Z", "Z");
    item.manifest.requested_end = new Date(endMs).toISOString().replace(".000Z", "Z");
  }
  const result = auditDatasetPanel({ ...baseOptions, datasets });
  assert.equal(result.complete, true);
  assert.equal(result.failures.length, 0);
});
