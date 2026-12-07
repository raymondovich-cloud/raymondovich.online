/* Version: 1.0.0 */
/* Updated: 2026-12-07 */
import { decimalCompare, decimalSum } from "./decimal.mjs";

/**
 * Preserve the legacy 15m -> 1h OHLCV aggregation contract.
 * Incomplete/invalid groups remain visible but are explicitly marked invalid.
 */
export function aggregate15mTo1h(rows, dataType, symbol) {
  if (!Array.isArray(rows)) throw new TypeError("15m rows must be an array");
  if (typeof dataType !== "string" || !dataType || typeof symbol !== "string" || !symbol) {
    throw new TypeError("dataType and symbol are required");
  }
  const groups = new Map();
  for (const row of rows) {
    if (!row || !Number.isSafeInteger(row.timestamp_ms) || row.timestamp_ms < 0) {
      throw new TypeError("Every 15m row must have a valid timestamp_ms");
    }
    const hourStart = Math.floor(row.timestamp_ms / 3600000) * 3600000;
    if (!groups.has(hourStart)) groups.set(hourStart, []);
    groups.get(hourStart).push(row);
  }
  return [...groups.entries()].sort((left, right) => left[0] - right[0]).map(([hourStart, group]) => {
    const sorted = [...group].sort((left, right) => left.timestamp_ms - right.timestamp_ms);
    const complete = sorted.length === 4
      && sorted.every((row, index) => row.timestamp_ms === hourStart + index * 900000 && row._valid !== false);
    const first = sorted[0];
    const last = sorted.at(-1);
    const high = sorted.reduce((best, row) => !best || decimalCompare(row.high, best) > 0 ? row.high : best, "");
    const low = sorted.reduce((best, row) => !best || decimalCompare(row.low, best) < 0 ? row.low : best, "");
    return {
      timestamp: new Date(hourStart).toISOString().replace(".000Z", "Z"),
      timestamp_ms: hourStart,
      symbol,
      interval: "1h",
      price_type: dataType,
      open: first?.open ?? "",
      high,
      low,
      close: last?.close ?? "",
      ...(dataType === "LAST_PRICE" ? {
        base_volume: decimalSum(sorted.map(row => row.base_volume)),
        quote_volume: decimalSum(sorted.map(row => row.quote_volume))
      } : {}),
      aggregation_valid: String(complete)
    };
  });
}
