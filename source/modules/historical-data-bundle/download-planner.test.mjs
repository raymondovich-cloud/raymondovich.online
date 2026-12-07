import test from "node:test";
import assert from "node:assert/strict";
import { buildDownloadPlan, buildDownloadPlans } from "./download-planner.mjs";

const day = 86400000;
const startMs = Date.UTC(2025, 0, 1);
const endMs = startMs + 365 * day;

test("Bybit plan expands multiple symbols into independent family/interval jobs and panels", () => {
  const plan = buildDownloadPlan({
    exchange: "BYBIT",
    symbols: ["BTCUSDT", "ETHUSDT"],
    dataTypes: ["LAST_PRICE", "MARK_PRICE", "FUNDING_RATE"],
    intervalsByDataType: {
      LAST_PRICE: ["15m", "1h"],
      MARK_PRICE: ["15m", "1h"]
    },
    startMs,
    endMs
  });

  assert.equal(plan.job_count, 10);
  assert.equal(plan.jobs.length, 10);
  assert.deepEqual(plan.panels.map(panel => panel.interval), ["15m", "1h"]);
  assert.ok(plan.panels.every(panel => panel.symbols.length === 2));
  assert.ok(plan.panels.every(panel => panel.required_data_types.length === 2));
  assert.equal(plan.jobs.filter(job => job.mode === "events").length, 2);
  assert.ok(plan.jobs.every(job => job.exchange === "BYBIT" && job.required));
  assert.ok(plan.jobs.every(job => job.requires_instrument_verification));
  assert.ok(plan.jobs.every(job => job.requested_range.start_ms === startMs
    && job.requested_range.end_exclusive_ms === endMs));
});

test("Bybit auxiliary series uses native 4h interval without candle-grid coercion", () => {
  const plan = buildDownloadPlan({
    exchange: "BYBIT",
    symbols: ["BTCUSDT"],
    dataTypes: ["OPEN_INTEREST"],
    intervalsByDataType: { OPEN_INTEREST: ["15m", "1h", "4h"] },
    startMs,
    endMs
  });
  assert.equal(plan.job_count, 3);
  assert.deepEqual(plan.jobs.map(job => job.interval), ["15m", "1h", "4h"]);
  assert.equal(plan.panels.length, 0);
});

test("Binance retention limits are explicit and never silently trim the requested range", () => {
  const plan = buildDownloadPlan({
    exchange: "BINANCE",
    symbols: ["BTCUSDT"],
    dataTypes: ["OPEN_INTEREST"],
    intervalsByDataType: { OPEN_INTEREST: ["1h"] },
    startMs,
    endMs,
    asOfMs: Date.UTC(2026, 1, 1)
  });
  const job = plan.jobs[0];
  assert.equal(plan.as_of_ms, Date.UTC(2026, 1, 1));
  assert.equal(job.retention.days, 30);
  assert.equal(job.retention.earliest_possible_start_ms, Date.UTC(2026, 1, 1) - 30 * day);
  assert.equal(job.retention.requested_start_within_window, false);
  assert.equal(job.retention.requested_range_overlaps_window, false);
  assert.equal(job.requested_range.start_ms, startMs);
  assert.equal(job.requested_range.end_exclusive_ms, endMs);
  assert.ok(job.retention.warning.includes("before the catalogued provider retention window"));
});

test("multi-exchange plans remain separate and never mix venue namespaces", () => {
  const result = buildDownloadPlans({
    exchanges: ["BYBIT", "BINANCE"],
    symbols: ["BTCUSDT", "ETHUSDT"],
    dataTypes: ["LAST_PRICE"],
    intervalsByDataType: { LAST_PRICE: ["15m"] },
    startMs,
    endMs
  });
  assert.equal(result.plans.length, 2);
  assert.equal(result.total_job_count, 4);
  assert.deepEqual(result.plans.map(plan => plan.exchange), ["BYBIT", "BINANCE"]);
  assert.ok(result.plans.every(plan => plan.jobs.every(job => job.exchange === plan.exchange)));
});

test("planner rejects unsupported provider intervals instead of substituting another series", () => {
  assert.throws(() => buildDownloadPlan({
    exchange: "BYBIT",
    symbols: ["BTCUSDT"],
    dataTypes: ["OPEN_INTEREST"],
    intervalsByDataType: { OPEN_INTEREST: ["2h"] },
    startMs,
    endMs
  }), /unsupported_interval/);
});

test("planner rejects intervals attached to event families", () => {
  assert.throws(() => buildDownloadPlan({
    exchange: "BYBIT",
    symbols: ["BTCUSDT"],
    dataTypes: ["FUNDING_RATE"],
    intervalsByDataType: { FUNDING_RATE: ["1h"] },
    startMs,
    endMs
  }), /must not have candle intervals/);
});

test("planner rejects misaligned UTC candle ranges", () => {
  assert.throws(() => buildDownloadPlan({
    exchange: "BYBIT",
    symbols: ["BTCUSDT"],
    dataTypes: ["LAST_PRICE"],
    intervalsByDataType: { LAST_PRICE: ["15m"] },
    startMs: startMs + 1,
    endMs
  }), /not aligned to 15m/);
});

test("planner rejects symbols outside the configured watchlist", () => {
  assert.throws(() => buildDownloadPlan({
    exchange: "BYBIT",
    symbols: ["UNKNOWNUSDT"],
    dataTypes: ["LAST_PRICE"],
    intervalsByDataType: { LAST_PRICE: ["15m"] },
    startMs,
    endMs
  }), /outside the configured watchlist/);
});

test("planner rejects duplicate symbols, unselected interval maps and non-candle required families", () => {
  const base = {
    exchange: "BYBIT",
    symbols: ["BTCUSDT"],
    dataTypes: ["LAST_PRICE", "FUNDING_RATE"],
    intervalsByDataType: { LAST_PRICE: ["15m"] },
    startMs,
    endMs
  };
  assert.throws(() => buildDownloadPlan({ ...base, symbols: ["BTCUSDT", "BTCUSDT"] }), /unique names/);
  assert.throws(() => buildDownloadPlan({ ...base, intervalsByDataType: { ...base.intervalsByDataType, MARK_PRICE: ["1h"] } }), /unselected data type/);
  assert.throws(() => buildDownloadPlan({ ...base, requiredPanelDataTypes: ["FUNDING_RATE"] }), /selected candle data type/);
});

test("planner rejects duplicate exchange identifiers after case normalization", () => {
  assert.throws(() => buildDownloadPlans({
    exchanges: ["bybit", "BYBIT"],
    symbols: ["BTCUSDT"],
    dataTypes: ["LAST_PRICE"],
    intervalsByDataType: { LAST_PRICE: ["15m"] },
    startMs,
    endMs
  }), /duplicate venue identifiers/);
});

test("planner marks optional job families without weakening required candle panels", () => {
  const plan = buildDownloadPlan({
    exchange: "BYBIT",
    symbols: ["BTCUSDT"],
    dataTypes: ["LAST_PRICE", "MARK_PRICE", "OPEN_INTEREST"],
    intervalsByDataType: {
      LAST_PRICE: ["15m"],
      MARK_PRICE: ["15m"],
      OPEN_INTEREST: ["15m"]
    },
    requiredDataTypes: ["LAST_PRICE", "MARK_PRICE"],
    startMs,
    endMs
  });
  assert.deepEqual(plan.required_data_types, ["LAST_PRICE", "MARK_PRICE"]);
  assert.deepEqual(plan.required_panel_data_types, ["LAST_PRICE", "MARK_PRICE"]);
  assert.equal(plan.jobs.find(job => job.data_type === "OPEN_INTEREST").required, false);
  assert.deepEqual(plan.panels[0].required_data_types, ["LAST_PRICE", "MARK_PRICE"]);
});


test("retention window is measured from planning time, not the requested end date", () => {
  const asOfMs = Date.UTC(2026, 1, 1);
  const recentStart = Date.UTC(2026, 0, 10);
  const recentEnd = Date.UTC(2026, 0, 15);
  const plan = buildDownloadPlan({
    exchange: "BINANCE",
    symbols: ["BTCUSDT"],
    dataTypes: ["OPEN_INTEREST"],
    intervalsByDataType: { OPEN_INTEREST: ["1h"] },
    startMs: recentStart,
    endMs: recentEnd,
    asOfMs
  });
  assert.equal(plan.jobs[0].retention.requested_start_within_window, true);
  assert.equal(plan.jobs[0].retention.earliest_possible_start_ms, asOfMs - 30 * day);
});

test("job identity includes the exact requested UTC range", () => {
  const base = {
    exchange: "BYBIT",
    symbols: ["BTCUSDT"],
    dataTypes: ["LAST_PRICE"],
    intervalsByDataType: { LAST_PRICE: ["15m"] },
    asOfMs: Date.UTC(2026, 1, 1)
  };
  const first = buildDownloadPlan({ ...base, startMs, endMs });
  const second = buildDownloadPlan({ ...base, startMs: startMs + day, endMs });
  assert.notEqual(first.jobs[0].job_id, second.jobs[0].job_id);
  assert.ok(first.jobs[0].job_id.endsWith("/" + startMs + "/" + endMs));
});


test("multi-venue plans share one as-of timestamp when caller omits it", () => {
  const result = buildDownloadPlans({
    exchanges: ["BYBIT", "BINANCE"],
    symbols: ["BTCUSDT"],
    dataTypes: ["OPEN_INTEREST"],
    intervalsByDataType: { OPEN_INTEREST: ["1h"] },
    startMs,
    endMs
  });
  assert.equal(result.plans[0].as_of_ms, result.plans[1].as_of_ms);
});


test("optional candle families remain optional when required panel families are explicit", () => {
  const plan = buildDownloadPlan({
    exchange: "BYBIT",
    symbols: ["BTCUSDT"],
    dataTypes: ["LAST_PRICE", "MARK_PRICE", "INDEX_PRICE"],
    intervalsByDataType: {
      LAST_PRICE: ["15m"],
      MARK_PRICE: ["15m"],
      INDEX_PRICE: ["15m"]
    },
    requiredDataTypes: ["LAST_PRICE", "MARK_PRICE"],
    startMs,
    endMs,
    asOfMs: Date.UTC(2026, 1, 1)
  });
  assert.equal(plan.jobs.filter(job => job.required).length, 2);
  assert.equal(plan.jobs.find(job => job.data_type === "INDEX_PRICE").required, false);
});

test("optional-only candle selections do not create an empty required panel", () => {
  const plan = buildDownloadPlan({
    exchange: "BYBIT",
    symbols: ["BTCUSDT"],
    dataTypes: ["LAST_PRICE"],
    intervalsByDataType: { LAST_PRICE: ["15m"] },
    requiredDataTypes: [],
    startMs,
    endMs
  });
  assert.equal(plan.jobs[0].required, false);
  assert.equal(plan.panels.length, 0);
});
