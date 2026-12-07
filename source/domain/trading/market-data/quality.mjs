/* Version: 1.0.0 */
/* Updated: 2026-12-07 */
import { decimalCompare, isDecimalString } from "./decimal.mjs";

const PRICE_TYPES_ALLOWING_NEGATIVE = new Set(["PREMIUM_INDEX_PRICE"]);

/**
 * Convert a provider candle array into the stable internal row contract.
 * Bybit V5 order: start, open, high, low, close, volume?, turnover?.
 */
export function normalizeBybitCandle(raw, { symbol, interval, dataType }) {
  if (!Array.isArray(raw) || raw.length < 5) {
    throw new TypeError("Malformed Bybit candle row");
  }
  if (typeof symbol !== "string" || !symbol || typeof interval !== "string" || !interval) {
    throw new TypeError("symbol and interval are required");
  }
  const timestampMs = Number(raw[0]);
  if (!Number.isSafeInteger(timestampMs) || timestampMs < 0 || timestampMs > 8640000000000000) {
    throw new TypeError("Invalid candle timestamp");
  }
  const hasVolume = dataType === "LAST_PRICE";
  if (hasVolume && raw.length < 7) throw new TypeError("Last Price candle is missing volume fields");
  const values = raw.slice(1, hasVolume ? 7 : 5);
  const [open, high, low, close] = values;
  const valid = validateOhlc({ open, high, low, close }, dataType)
    && (!hasVolume || values.slice(4).every(value => isDecimalString(value) && decimalCompare(value, "0") >= 0));
  return {
    timestamp_ms: timestampMs,
    timestamp: new Date(timestampMs).toISOString(),
    symbol,
    interval,
    data_type: dataType,
    open: String(open),
    high: String(high),
    low: String(low),
    close: String(close),
    ...(hasVolume ? { base_volume: String(values[4]), quote_volume: String(values[5]) } : {}),
    ohlc_valid: String(valid),
    quality_status: valid ? "valid" : "invalid"
  };
}

export function validateOhlc({ open, high, low, close }, dataType) {
  const values = [open, high, low, close];
  if (!values.every(isDecimalString)) return false;
  if (!PRICE_TYPES_ALLOWING_NEGATIVE.has(dataType) && values.some(value => decimalCompare(value, "0") <= 0)) {
    return false;
  }
  return decimalCompare(high, open) >= 0
    && decimalCompare(high, close) >= 0
    && decimalCompare(low, open) <= 0
    && decimalCompare(low, close) <= 0
    && decimalCompare(high, low) >= 0;
}

/**
 * Audit timestamps against a fixed UTC grid without filling missing periods.
 * Only a bounded sample of missing timestamps is returned to avoid large reports.
 */
export function auditTimestampGrid(timestamps, { startMs, endMs, stepMs, sampleLimit = 20 }) {
  if (!Array.isArray(timestamps) || !Number.isSafeInteger(startMs)
    || !Number.isSafeInteger(endMs) || !Number.isSafeInteger(stepMs)
    || stepMs <= 0 || startMs >= endMs || (endMs - startMs) % stepMs !== 0) {
    throw new TypeError("Invalid fixed-grid audit input");
  }
  const expected = (endMs - startMs) / stepMs;
  const seen = new Set();
  const duplicates = [];
  const outOfRange = [];
  const invalid = [];
  const valid = [];
  let monotonic = true;
  let previousInput = null;
  for (const timestamp of timestamps) {
    if (!Number.isSafeInteger(timestamp)) {
      invalid.push(timestamp);
      continue;
    }
    if (timestamp < startMs || timestamp >= endMs || (timestamp - startMs) % stepMs !== 0) {
      outOfRange.push(timestamp);
      continue;
    }
    if (previousInput !== null && timestamp <= previousInput) monotonic = false;
    previousInput = timestamp;
    if (seen.has(timestamp)) {
      duplicates.push(timestamp);
      continue;
    }
    seen.add(timestamp);
    valid.push(timestamp);
  }
  valid.sort((a, b) => a - b);
  const missingSamples = [];
  let missing = 0;
  for (let timestamp = startMs; timestamp < endMs; timestamp += stepMs) {
    if (!seen.has(timestamp)) {
      missing += 1;
      if (missingSamples.length < sampleLimit) missingSamples.push(timestamp);
    }
  }
  return {
    expected,
    received: timestamps.length,
    unique_in_range: seen.size,
    missing,
    missing_samples_ms: missingSamples,
    duplicates: duplicates.length,
    duplicate_samples_ms: duplicates.slice(0, sampleLimit),
    out_of_range: outOfRange.length,
    out_of_range_samples: outOfRange.slice(0, sampleLimit),
    invalid_timestamps: invalid.length,
    monotonic,
    complete: missing === 0 && duplicates.length === 0 && outOfRange.length === 0 && invalid.length === 0
  };
}


/** Validate a decimal string against inclusive decimal-string bounds. */
export function isDecimalInRange(value, minimum, maximum) {
  if (!isDecimalString(value)) return false;
  if (minimum !== null && minimum !== undefined && decimalCompare(value, minimum) < 0) return false;
  if (maximum !== null && maximum !== undefined && decimalCompare(value, maximum) > 0) return false;
  return true;
}

/** Validate a collection of non-negative decimal strings without Number coercion. */
export function areNonNegativeDecimals(values) {
  return Array.isArray(values)
    && values.length > 0
    && values.every(value => isDecimalString(value) && decimalCompare(value, "0") >= 0);
}

/** Funding rates may be positive, zero, or negative; only decimal syntax is asserted. */
export function isValidFundingRate(value) {
  return isDecimalString(value);
}
