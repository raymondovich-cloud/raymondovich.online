import test from "node:test";
import assert from "node:assert/strict";
import { compareTimestampGrids, auditCandleDatasetAlignment } from "./consistency.mjs";

test("timestamp grids align only when values and strict ordering match", () => {
  const aligned = compareTimestampGrids([0, 900000, 1800000], [0, 900000, 1800000]);
  assert.equal(aligned.aligned, true);
  assert.equal(aligned.mismatch_count, 0);
  const shifted = compareTimestampGrids([0, 900000, 1800000], [0, 900001, 1800000]);
  assert.equal(shifted.aligned, false);
  assert.equal(shifted.mismatch_count, 1);
  assert.deepEqual(shifted.mismatch_samples, [{ index: 1, reference_ms: 900000, candidate_ms: 900001 }]);
  assert.equal(compareTimestampGrids([0, 0], [0, 0]).aligned, false);
  assert.equal(compareTimestampGrids([0, 900000], [0, 900001], { sampleLimit: 0 }).aligned, false);
});

test("dataset panel compares candle families to a reference and excludes funding", () => {
  const result = auditCandleDatasetAlignment([
    { data_type: "LAST_PRICE", interval: "15m", timestamps_ms: [0, 900000] },
    { data_type: "MARK_PRICE", interval: "15m", timestamps_ms: [0, 900000] },
    { data_type: "INDEX_PRICE", interval: "15m", timestamps_ms: [0, 1800000] }
  ], { referenceDataType: "LAST_PRICE" });
  assert.equal(result.aligned, false);
  assert.equal(result.comparisons[0].aligned, true);
  assert.equal(result.comparisons[1].aligned, false);
  assert.throws(() => auditCandleDatasetAlignment([
    { data_type: "LAST_PRICE", interval: "15m", timestamps_ms: [0] },
    { data_type: "FUNDING_RATE", interval: "funding", timestamps_ms: [0] }
  ], { referenceDataType: "LAST_PRICE" }), /Event streams/);
});

test("dataset panel rejects duplicate and missing reference families", () => {
  assert.throws(() => auditCandleDatasetAlignment([
    { data_type: "LAST_PRICE", interval: "15m", timestamps_ms: [0] },
    { data_type: "LAST_PRICE", interval: "15m", timestamps_ms: [0] }
  ], { referenceDataType: "LAST_PRICE" }), /Duplicate/);
  assert.throws(() => auditCandleDatasetAlignment([
    { data_type: "MARK_PRICE", interval: "15m", timestamps_ms: [0] },
    { data_type: "INDEX_PRICE", interval: "15m", timestamps_ms: [0] }
  ], { referenceDataType: "LAST_PRICE" }), /Reference/);
});
