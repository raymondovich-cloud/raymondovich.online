import test from "node:test";
import assert from "node:assert/strict";
import { decimalCompare, decimalEqual, decimalSum, isDecimalString } from "./decimal.mjs";
import {
  auditTimestampGrid, normalizeBybitCandle, validateOhlc,
  isDecimalInRange, areNonNegativeDecimals, isValidFundingRate
} from "./quality.mjs";
import { buildBundleManifest, buildDatasetManifest } from "./manifest.mjs";

test("decimal primitives preserve exact arithmetic beyond IEEE-754 precision", () => {
  assert.equal(decimalSum(["25348350.8449", "360036486.5665", "135236615.0667", "87615068.0812"]), "608236520.5593");
  assert.equal(decimalCompare("0.10000000000000001", "0.1"), 1);
  assert.equal(decimalEqual("1.2300", "1.23"), true);
  assert.equal(decimalSum(["-0.1", "0.03"]), "-0.07");
  assert.equal(isDecimalString("-0.0001"), true);
  assert.equal(isDecimalString("1e-8"), false);
  assert.throws(() => decimalSum(["1", "NaN"]));
  assert.throws(() => decimalCompare(0.1, "0.1"), /Number may already be imprecise/);
});

test("Bybit candle normalization preserves decimal strings and Last volume", () => {
  const row = normalizeBybitCandle(
    ["1796421600000", "100.10", "101.00", "99.50", "100.25", "12.300", "1234.500"],
    { symbol: "BTCUSDT", interval: "15m", dataType: "LAST_PRICE" }
  );
  assert.equal(row.open, "100.10");
  assert.equal(row.base_volume, "12.300");
  assert.equal(row.quote_volume, "1234.500");
  assert.equal(row.quality_status, "valid");
  assert.throws(() => normalizeBybitCandle(
    ["8640000000000001", "100", "101", "99", "100"],
    { symbol: "BTCUSDT", interval: "15m", dataType: "MARK_PRICE" }
  ), /timestamp/);
});

test("Premium Index accepts negative values but enforces OHLC ordering", () => {
  assert.equal(validateOhlc({ open: "-0.001", high: "-0.0005", low: "-0.002", close: "-0.0015" }, "PREMIUM_INDEX_PRICE"), true);
  assert.equal(validateOhlc({ open: "-0.001", high: "-0.002", low: "-0.003", close: "-0.0015" }, "PREMIUM_INDEX_PRICE"), false);
  assert.equal(validateOhlc({ open: "0", high: "1", low: "0", close: "1" }, "LAST_PRICE"), false);
});

test("fixed UTC grid audit reports missing, duplicate and out-of-range timestamps without filling", () => {
  const result = auditTimestampGrid([0, 900000, 900000, 2700000, -900000], {
    startMs: 0, endMs: 3600000, stepMs: 900000
  });
  assert.equal(result.expected, 4);
  assert.equal(result.unique_in_range, 3);
  assert.equal(result.missing, 1);
  assert.equal(result.duplicates, 1);
  assert.equal(result.out_of_range, 1);
  assert.equal(result.complete, false);
  assert.equal(result.monotonic, false);
  assert.deepEqual(result.missing_samples_ms, [1800000]);
});

test("dataset and bundle manifests validate hashes and retain independent dataset records", () => {
  const digest = "a".repeat(64);
  const dataset = buildDatasetManifest({
    exchange: "Bybit", marketType: "linear", symbol: "BTCUSDT", dataType: "LAST_PRICE",
    interval: "15m", endpoint: "/v5/market/kline", start: "2026-01-01T00:00:00Z",
    end: "2026-01-02T00:00:00Z", retrievedAt: "2026-01-02T00:01:00Z",
    rowCount: 96, quality: { complete: true, missing: 0, duplicates: 0, invalid: 0 },
    csvSha256: digest
  });
  assert.equal(dataset.market_type, "linear");
  assert.equal(dataset.csv_sha256, digest);
  const bundle = buildBundleManifest({ retrievedAt: "2026-01-02T00:02:00Z", datasets: [dataset] });
  assert.equal(bundle.dataset_count, 1);
  assert.equal(bundle.datasets[0].symbol, "BTCUSDT");
  assert.throws(() => buildBundleManifest({ retrievedAt: "x", datasets: [{ ...dataset, csv_sha256: "bad" }] }));
  assert.throws(() => buildDatasetManifest({ ...dataset, csv_sha256: "bad" }));
});


test("shared auxiliary validators use exact decimal comparisons and preserve negative funding rates", () => {
  assert.equal(areNonNegativeDecimals(["0", "12345678901234567890.00000001"]), true);
  assert.equal(areNonNegativeDecimals(["0.1", "-0.0001"]), false);
  assert.equal(isDecimalInRange("0.999999999999999999", "0", "1"), true);
  assert.equal(isDecimalInRange("1.000000000000000001", "0", "1"), false);
  assert.equal(isDecimalInRange("NaN", "0", "1"), false);
  assert.equal(isValidFundingRate("-0.000125"), true);
  assert.equal(isValidFundingRate("0"), true);
  assert.equal(isValidFundingRate("Infinity"), false);
});
