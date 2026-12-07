import test from "node:test";
import assert from "node:assert/strict";
import { aggregate15mTo1h } from "./aggregation.mjs";

const hour = Date.parse("2026-11-29T13:00:00Z");
const baseRows = [
  ["58930.6", "59029.4", "58824", "58866", "430.022", "25348350.8449"],
  ["58866", "60019.4", "58850", "59773.9", "6038.777", "360036486.5665"],
  ["59773.9", "60091.1", "59525.6", "59547.1", "2262.913", "135236615.0667"],
  ["59547.1", "59689.8", "59360.3", "59651", "1471.855", "87615068.0812"]
].map((values, index) => ({
  timestamp_ms: hour + index * 900000,
  open: values[0], high: values[1], low: values[2], close: values[3],
  base_volume: values[4], quote_volume: values[5], _valid: true
}));

test("15m to 1h aggregation preserves exact OHLCV and timestamp semantics", () => {
  const result = aggregate15mTo1h(baseRows, "LAST_PRICE", "BTCUSDT");
  assert.equal(result.length, 1);
  assert.equal(result[0].timestamp_ms, hour);
  assert.equal(result[0].timestamp, "2026-11-29T13:00:00.000Z");
  assert.equal(result[0].open, "58930.6");
  assert.equal(result[0].high, "60091.1");
  assert.equal(result[0].low, "58824");
  assert.equal(result[0].close, "59651");
  assert.equal(result[0].base_volume, "10203.567");
  assert.equal(result[0].quote_volume, "608236520.5593");
  assert.equal(result[0].aggregation_valid, "true");
});

test("incomplete, duplicate and invalid 15m groups remain marked invalid", () => {
  const missing = aggregate15mTo1h(baseRows.slice(0, 3), "LAST_PRICE", "BTCUSDT");
  assert.equal(missing[0].aggregation_valid, "false");
  const duplicate = aggregate15mTo1h([...baseRows, { ...baseRows[0] }], "LAST_PRICE", "BTCUSDT");
  assert.equal(duplicate[0].aggregation_valid, "false");
  const invalid = aggregate15mTo1h(baseRows.map((row, index) => index === 2 ? { ...row, _valid: false } : row), "LAST_PRICE", "BTCUSDT");
  assert.equal(invalid[0].aggregation_valid, "false");
});

test("Mark Price aggregation keeps OHLC and does not create volume fields", () => {
  const rows = baseRows.map(({ base_volume, quote_volume, ...row }) => row);
  const result = aggregate15mTo1h(rows, "MARK_PRICE", "BTCUSDT");
  assert.equal(result[0].aggregation_valid, "true");
  assert.equal("base_volume" in result[0], false);
  assert.equal("quote_volume" in result[0], false);
});

test("aggregation rejects malformed inputs", () => {
  assert.throws(() => aggregate15mTo1h({}, "LAST_PRICE", "BTCUSDT"), /array/);
  assert.throws(() => aggregate15mTo1h([{ timestamp_ms: -1 }], "LAST_PRICE", "BTCUSDT"), /timestamp/);
  assert.throws(() => aggregate15mTo1h([], "", "BTCUSDT"), /required/);
});
