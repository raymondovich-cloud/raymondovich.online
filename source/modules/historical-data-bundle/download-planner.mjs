/* Version: 1.0.0 */
/* Updated: 2026-12-07 */
import { MARKET_DATA_CATALOG, getDatasetCapability } from "../../domain/trading/market-data/catalog.js";

const DAY_MS = 86400000;

function uniqueNames(values, field) {
  if (!Array.isArray(values) || values.length === 0
    || values.some(value => typeof value !== "string" || value.length === 0)
    || new Set(values).size !== values.length) {
    throw new TypeError(field + " must be a non-empty array of unique names");
  }
  return [...values];
}

function validateRange(startMs, endMs) {
  if (!Number.isSafeInteger(startMs) || !Number.isSafeInteger(endMs)
    || startMs < 0 || endMs <= startMs || endMs > 8640000000000000) {
    throw new TypeError("A valid non-empty UTC [start,end) range is required");
  }
  return { start_ms: startMs, end_exclusive_ms: endMs, semantics: "[start, end)" };
}

function requireIntervals(intervalsByDataType, dataType, mode) {
  const intervals = intervalsByDataType[dataType] ?? [];
  if (mode === "events" || mode === "snapshot") {
    if (intervals.length !== 0) {
      throw new TypeError(dataType + " is " + mode + " and must not have candle intervals");
    }
    return [];
  }
  return uniqueNames(intervals, "intervalsByDataType." + dataType);
}

function retentionInfo(retentionDays, range, asOfMs) {
  if (retentionDays === null || retentionDays === undefined) return null;
  const earliestPossibleStartMs = Math.max(0, asOfMs - retentionDays * DAY_MS);
  return {
    days: retentionDays,
    earliest_possible_start_ms: earliestPossibleStartMs,
    requested_start_within_window: range.start_ms >= earliestPossibleStartMs,
    requested_range_overlaps_window: range.end_exclusive_ms > earliestPossibleStartMs,
    warning: range.start_ms < earliestPossibleStartMs
      ? "Requested range begins before the catalogued provider retention window; do not assume older observations are available."
      : null
  };
}

/**
 * Build a deterministic job plan for exactly one exchange. A plan never
 * combines venues; multi-exchange selection is represented as separate plans.
 * Symbol allowlisting is not instrument availability proof: adapters must
 * verify each symbol through the venue's current public metadata endpoint.
 */
export function buildDownloadPlan({
  exchange,
  symbols,
  dataTypes,
  intervalsByDataType = {},
  startMs,
  endMs,
  requiredDataTypes,
  requiredPanelDataTypes,
  asOfMs = Date.now()
}) {
  const catalog = MARKET_DATA_CATALOG;
  const exchangeId = String(exchange ?? "").toUpperCase();
  const exchangeDefinition = catalog.exchanges?.[exchangeId];
  if (!exchangeDefinition) throw new TypeError("Unsupported exchange: " + exchange);
  const selectedSymbols = uniqueNames(symbols, "symbols");
  const selectedDataTypes = uniqueNames(dataTypes, "dataTypes");
  const range = validateRange(startMs, endMs);
  if (!Number.isSafeInteger(asOfMs) || asOfMs < 0 || asOfMs > 8640000000000000) {
    throw new TypeError("asOfMs must be a non-negative UTC millisecond timestamp");
  }

  if (!intervalsByDataType || typeof intervalsByDataType !== "object" || Array.isArray(intervalsByDataType)) {
    throw new TypeError("intervalsByDataType must be an object");
  }
  for (const key of Object.keys(intervalsByDataType)) {
    if (!selectedDataTypes.includes(key)) {
      throw new TypeError("Intervals supplied for unselected data type: " + key);
    }
  }

  for (const symbol of selectedSymbols) {
    if (!catalog.symbols?.includes(symbol)) {
      throw new TypeError("Symbol is outside the configured watchlist: " + symbol);
    }
  }

  const definitions = selectedDataTypes.map(dataType => {
    const definition = catalog.dataTypes?.[dataType];
    if (!definition) throw new TypeError("Unknown data type: " + dataType);
    const capability = getDatasetCapability(exchangeId, dataType);
    if (!capability.supported && capability.reason !== "interval_required") {
      throw new TypeError(dataType + " is unsupported on " + exchangeId + ": " + capability.reason);
    }
    const intervals = requireIntervals(intervalsByDataType, dataType, capability.mode);
    return { dataType, definition, capability, intervals };
  });

  const candleDefinitions = definitions.filter(item => item.capability.mode === "candles");
  const requiredJobs = requiredDataTypes === undefined
    ? [...selectedDataTypes]
    : (requiredDataTypes.length === 0 ? [] : uniqueNames(requiredDataTypes, "requiredDataTypes"));
  for (const dataType of requiredJobs) {
    if (!selectedDataTypes.includes(dataType)) {
      throw new TypeError("Required job family must be selected: " + dataType);
    }
  }
  const candleTypes = new Set(candleDefinitions.map(item => item.dataType));
  const requiredPanels = requiredPanelDataTypes === undefined
    ? requiredJobs.filter(dataType => candleTypes.has(dataType))
    : (requiredPanelDataTypes.length === 0 ? [] : uniqueNames(requiredPanelDataTypes, "requiredPanelDataTypes"));
  for (const dataType of requiredPanels) {
    if (!candleTypes.has(dataType)) {
      throw new TypeError("Required panel family must be a selected candle data type: " + dataType);
    }
  }

  const jobs = [];
  for (const symbol of selectedSymbols) {
    for (const item of definitions) {
      const intervals = item.intervals.length ? item.intervals : [null];
      for (const interval of intervals) {
        const capability = interval === null
          ? item.capability
          : getDatasetCapability(exchangeId, item.dataType, interval);
        if (!capability.supported) {
          throw new TypeError(item.dataType + " " + interval + " is unsupported on " + exchangeId
            + ": " + capability.reason);
        }
        const duration = interval === null || item.capability.mode !== "candles" ? null
          : catalog.candleIntervals.find(candidate => candidate.id === interval)?.durationMs;
        if (duration !== null && (!Number.isSafeInteger(duration)
          || range.start_ms % duration !== 0 || range.end_exclusive_ms % duration !== 0)) {
          throw new TypeError("Requested UTC range is not aligned to " + interval + " boundaries");
        }
        const retention = retentionInfo(capability.retentionDays, range, asOfMs);
        jobs.push({
          job_id: [exchangeId, exchangeDefinition.marketType, symbol, item.dataType,
            interval ?? (item.capability.mode === "events" ? "event" : item.capability.mode), range.start_ms, range.end_exclusive_ms].join("/"),
          exchange: exchangeId,
          exchange_name: exchangeDefinition.name,
          market_type: exchangeDefinition.marketType,
          symbol,
          data_type: item.dataType,
          data_family: item.definition.family,
          mode: capability.mode,
          endpoint: capability.endpoint,
          interval,
          required: requiredJobs.includes(item.dataType),
          retention,
          requested_range: { ...range },
          requires_instrument_verification: true
        });
      }
    }
  }

  const panels = [];
  for (const interval of [...new Set(candleDefinitions.flatMap(item => item.intervals))]) {
    const stepMs = catalog.candleIntervals.find(candidate => candidate.id === interval)?.durationMs;
    if (!Number.isSafeInteger(stepMs) || range.start_ms % stepMs !== 0 || range.end_exclusive_ms % stepMs !== 0) {
      throw new TypeError("Requested UTC range is not aligned to " + interval + " boundaries");
    }
    const panelRequiredTypes = requiredPanels.filter(dataType =>
      candleDefinitions.some(item => item.dataType === dataType && item.intervals.includes(interval)));
    if (panelRequiredTypes.length === 0) continue;
    panels.push({
      panel_id: [exchangeId, exchangeDefinition.marketType, interval].join("/"),
      exchange: exchangeId,
      market_type: exchangeDefinition.marketType,
      symbols: [...selectedSymbols],
      interval,
      step_ms: stepMs,
      required_data_types: panelRequiredTypes,
      requested_range: { ...range }
    });
  }

  return {
    schema_version: 1,
    exchange: exchangeId,
    market_type: exchangeDefinition.marketType,
    symbols: selectedSymbols,
    data_types: selectedDataTypes,
    required_data_types: requiredJobs,
    required_panel_data_types: requiredPanels,
    requested_range: range,
    as_of_ms: asOfMs,
    jobs,
    panels,
    job_count: jobs.length,
    requires_instrument_verification: true,
    venue_isolation: "one plan contains exactly one exchange; never merge or substitute venue data"
  };
}

/** Build separate immutable-by-convention plans for selected venues. */
export function buildDownloadPlans({ exchanges, ...selection }) {
  const selectedExchanges = uniqueNames(exchanges, "exchanges")
    .map(exchange => String(exchange).toUpperCase());
  if (new Set(selectedExchanges).size !== selectedExchanges.length) {
    throw new TypeError("exchanges must not contain duplicate venue identifiers");
  }
  const asOfMs = selection.asOfMs ?? Date.now();
  const plans = selectedExchanges.map(exchange =>
    buildDownloadPlan({ ...selection, asOfMs, exchange }));
  return {
    schema_version: 1,
    plans,
    total_job_count: plans.reduce((sum, plan) => sum + plan.job_count, 0),
    venue_isolation: "each exchange has a separate plan and separate dataset namespace"
  };
}
