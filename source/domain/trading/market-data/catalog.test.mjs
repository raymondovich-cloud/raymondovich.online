import test from "node:test";
import assert from "node:assert/strict";
import {
  MARKET_DATA_CATALOG,
  getDatasetCapability
} from "./catalog.js";

test("catalog defines the five initial symbols and five candle intervals", () => {
  assert.deepEqual(MARKET_DATA_CATALOG.symbols, [
    "BTCUSDT", "ETHUSDT", "SOLUSDT", "XRPUSDT", "DOGEUSDT"
  ]);
  assert.deepEqual(MARKET_DATA_CATALOG.candleIntervals.map(item => item.id), [
    "5m", "15m", "30m", "1h", "2h"
  ]);
});

test("catalog is immutable", () => {
  assert.equal(Object.isFrozen(MARKET_DATA_CATALOG), true);
  assert.equal(Object.isFrozen(MARKET_DATA_CATALOG.dataTypes.LAST_PRICE.exchanges.BYBIT.intervals), true);
});

test("both venues expose the four primary candle families on the agreed intervals", () => {
  for (const exchange of ["BYBIT", "BINANCE"]) {
    for (const type of ["LAST_PRICE", "MARK_PRICE", "INDEX_PRICE", "PREMIUM_INDEX_PRICE"]) {
      for (const interval of ["5m", "15m", "30m", "1h", "2h"]) {
        assert.equal(getDatasetCapability(exchange, type, interval).supported, true);
      }
    }
  }
});

test("Bybit Open Interest and Long/Short do not invent a 2h interval", () => {
  for (const type of ["OPEN_INTEREST", "LONG_SHORT_RATIO"]) {
    assert.equal(getDatasetCapability("BYBIT", type, "1h").supported, true);
    assert.equal(getDatasetCapability("BYBIT", type, "2h").supported, false);
  }
});

test("limited Binance history is explicit in capability metadata", () => {
  for (const type of ["OPEN_INTEREST", "LONG_SHORT_RATIO", "BASIS", "TAKER_BUY_SELL_VOLUME"]) {
    const capability = getDatasetCapability("BINANCE", type, "2h");
    assert.equal(capability.supported, true);
    assert.equal(capability.retentionDays, 30);
  }
});

test("funding is represented as events, not resampled candles", () => {
  for (const exchange of ["BYBIT", "BINANCE"]) {
    const capability = getDatasetCapability(exchange, "FUNDING_RATE");
    assert.equal(capability.supported, true);
    assert.equal(capability.mode, "events");
    assert.deepEqual(capability.availableIntervals, []);
  }
});

test("Bybit Basis is a snapshot, not historical candles", () => {
  const capability = getDatasetCapability("BYBIT", "BASIS");
  assert.equal(capability.supported, true);
  assert.equal(capability.mode, "snapshot");
  assert.match(MARKET_DATA_CATALOG.dataTypes.BASIS.exchanges.BYBIT.semanticNote, /not a historical series/);
});

test("unknown exchange, data type, and missing intervals fail closed", () => {
  assert.equal(getDatasetCapability("UNKNOWN", "LAST_PRICE", "1h").reason, "unknown_exchange");
  assert.equal(getDatasetCapability("BYBIT", "UNKNOWN", "1h").reason, "unknown_data_type");
  assert.equal(getDatasetCapability("BYBIT", "LAST_PRICE").reason, "interval_required");
  assert.equal(getDatasetCapability("BYBIT", "TAKER_BUY_SELL_VOLUME", "1h").reason, "unsupported_exchange");
  assert.equal(getDatasetCapability("__proto__", "LAST_PRICE", "1h").reason, "unknown_exchange");
  assert.equal(getDatasetCapability("BYBIT", "__proto__", "1h").reason, "unknown_data_type");
});
