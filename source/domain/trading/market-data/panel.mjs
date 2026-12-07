/* Version: 1.0.0 */
/* Updated: 2026-12-07 */
import { auditTimestampGrid } from "./quality.mjs";
import { compareTimestampGrids } from "./consistency.mjs";

function requireNonEmptyString(value, name) {
  if (typeof value !== "string" || value.length === 0) throw new TypeError(name + " is required");
  return value;
}

function requireTimestamp(value, name) {
  if (!Number.isSafeInteger(value) || value < 0 || value > 8640000000000000) {
    throw new TypeError(name + " must be a non-negative UTC millisecond timestamp");
  }
}

function countIsValid(value) {
  return Number.isSafeInteger(value) && value >= 0;
}

function utcTimestampMatches(value, expectedMs) {
  if (typeof value !== "string"
    || !/^\\d{4}-\\d{2}-\\d{2}T\\d{2}:\\d{2}:\\d{2}(?:\\.\\d{3})?Z$/.test(value)) {
    return false;
  }
  const parsed = Date.parse(value);
  if (!Number.isFinite(parsed) || parsed !== expectedMs) return false;
  const canonical = new Date(parsed).toISOString();
  return value === canonical || value === canonical.replace(".000Z", "Z");
}

function utcTimestampMs(value) {
  if (typeof value !== "string"
    || !/^\\d{4}-\\d{2}-\\d{2}T\\d{2}:\\d{2}:\\d{2}(?:\\.\\d{1,3})?Z$/.test(value)) {
    return null;
  }
  const parsed = Date.parse(value);
  if (!Number.isFinite(parsed)) return null;
  const canonical = new Date(parsed).toISOString();
  return canonical === value || canonical.replace(".000Z", "Z") === value ? parsed : null;
}

function datasetKey(symbol, dataType, interval) {
  return [symbol, dataType, interval ?? "event"].join("/");
}

/**
 * Audit a single-venue, equal-range panel. Call once per exchange and interval.
 * Candle datasets must contain every timestamp in [startMs, endMs), with no
 * duplicates or invalid rows. Funding/event datasets are never grid-filled:
 * they remain unverified unless explicit historical schedule and coverage
 * evidence is supplied by the caller.
 */
export function auditDatasetPanel({
  datasets,
  exchange,
  marketType,
  symbols,
  startMs,
  endMs,
  interval,
  stepMs,
  requiredDataTypes,
  eventDataTypes = []
}) {
  requireNonEmptyString(exchange, "exchange");
  requireNonEmptyString(marketType, "marketType");
  requireNonEmptyString(interval, "interval");
  requireTimestamp(startMs, "startMs");
  requireTimestamp(endMs, "endMs");
  if (startMs >= endMs) throw new TypeError("Panel range must be non-empty");
  if (!Number.isSafeInteger(stepMs) || stepMs <= 0 || (endMs - startMs) % stepMs !== 0) {
    throw new TypeError("stepMs must divide the requested panel range exactly");
  }
  if (!Array.isArray(symbols) || symbols.length === 0
    || symbols.some(symbol => typeof symbol !== "string" || !symbol)
    || new Set(symbols).size !== symbols.length) {
    throw new TypeError("symbols must be a non-empty array of unique names");
  }
  if (!Array.isArray(requiredDataTypes) || requiredDataTypes.length === 0
    || requiredDataTypes.some(type => typeof type !== "string" || !type)
    || new Set(requiredDataTypes).size !== requiredDataTypes.length) {
    throw new TypeError("requiredDataTypes must be a non-empty array of unique names");
  }
  if (!Array.isArray(eventDataTypes)
    || eventDataTypes.some(type => typeof type !== "string" || !type)
    || new Set(eventDataTypes).size !== eventDataTypes.length) {
    throw new TypeError("eventDataTypes must be an array of unique event family names");
  }
  if (!Array.isArray(datasets)) throw new TypeError("datasets must be an array");

  const eventTypes = new Set(eventDataTypes);
  const requiredKeys = new Set();
  for (const symbol of symbols) {
    for (const dataType of requiredDataTypes) {
      requiredKeys.add(datasetKey(symbol, dataType, eventTypes.has(dataType) ? null : interval));
    }
  }

  const seen = new Set();
  const audited = [];
  const failures = [];
  const optionalFailures = [];
  const candleGrids = new Map();

  for (const dataset of datasets) {
    if (!dataset || !dataset.manifest || !Array.isArray(dataset.rows)) {
      throw new TypeError("Each dataset requires a manifest and rows array");
    }
    const manifest = dataset.manifest;
    const symbol = requireNonEmptyString(manifest.symbol, "manifest.symbol");
    const dataType = requireNonEmptyString(manifest.data_type, "manifest.data_type");
    const isEvent = eventTypes.has(dataType);
    const datasetInterval = manifest.interval ?? null;
    const key = datasetKey(symbol, dataType, datasetInterval);
    if (seen.has(key)) {
      const duplicate = { key, required: requiredKeys.has(key), reason: "duplicate_dataset" };
      (duplicate.required ? failures : optionalFailures).push(duplicate);
      continue;
    }
    seen.add(key);

    const reasons = [];
    if (!symbols.includes(symbol)) reasons.push("symbol_outside_panel");
    if (manifest.exchange !== exchange) reasons.push("exchange_mismatch");
    if (manifest.market_type !== marketType) reasons.push("market_type_mismatch");
    if (utcTimestampMs(manifest.requested_start) !== startMs
      || utcTimestampMs(manifest.requested_end) !== endMs) {
      reasons.push("requested_range_mismatch");
    }
    if (isEvent ? datasetInterval !== null : datasetInterval !== interval) {
      reasons.push("interval_mismatch");
    }

    const quality = manifest.quality;
    if (!quality || typeof quality !== "object") {
      reasons.push("quality_missing");
    } else {
      for (const field of ["received", "duplicates", "invalid", "out_of_range"]) {
        if (!countIsValid(quality[field])) reasons.push("quality_" + field + "_invalid");
      }
      if (quality.complete !== true) reasons.push("source_quality_incomplete");
      if (quality.duplicates !== 0) reasons.push("duplicates_present");
      if (quality.invalid !== 0) reasons.push("invalid_rows_present");
      if (quality.out_of_range !== 0) reasons.push("out_of_range_rows_present");
      if (quality.received !== dataset.rows.length) reasons.push("manifest_received_count_mismatch");
    }
    if (manifest.row_count !== dataset.rows.length) reasons.push("manifest_row_count_mismatch");

    const timestamps = dataset.rows.map(row => row?.timestamp_ms);
    const timestampsValid = timestamps.every(value => Number.isSafeInteger(value)
      && value >= 0 && value <= 8640000000000000);
    if (!timestampsValid) reasons.push("invalid_timestamp");
    const strictlyIncreasing = timestampsValid
      && timestamps.every((value, index) => index === 0 || value > timestamps[index - 1]);
    if (timestampsValid && !strictlyIncreasing) reasons.push("timestamps_not_strictly_increasing");

    let coverage = null;
    if (isEvent) {
      const evidence = dataset.coverageEvidence;
      const evidenceValid = evidence?.status === "verified"
        && evidence.eventScheduleVerified === true
        && Number.isSafeInteger(evidence.startMs)
        && Number.isSafeInteger(evidence.endMs)
        && evidence.startMs <= startMs
        && evidence.endMs >= endMs
        && typeof evidence.method === "string" && evidence.method.length > 0;
      const eventRowsInRange = timestampsValid
        && timestamps.every(value => value >= startMs && value < endMs);
      if (!eventRowsInRange) reasons.push("event_timestamp_outside_range");
      if (dataset.rows.length === 0) reasons.push("event_stream_empty");
      if (quality?.integrity_valid !== true) reasons.push("event_integrity_not_verified");
      if (!evidenceValid) reasons.push("event_historical_coverage_unverified");
      coverage = {
        kind: "event",
        integrity_valid: quality?.integrity_valid === true,
        historical_coverage_verified: evidenceValid,
        event_count: dataset.rows.length
      };
    } else {
      const grid = timestampsValid
        ? auditTimestampGrid(timestamps, { startMs, endMs, stepMs })
        : null;
      if (!grid) {
        reasons.push("candle_grid_unavailable");
      } else {
        if (grid.missing !== 0) reasons.push("missing_candles");
        if (grid.duplicates !== 0) reasons.push("duplicate_candles");
        if (grid.out_of_range !== 0 || grid.invalid_timestamps !== 0) reasons.push("invalid_candle_timestamps");
        if (!grid.monotonic) reasons.push("candle_grid_not_monotonic");
        if (quality?.expected !== grid.expected || quality?.received !== grid.received
          || quality?.missing !== grid.missing) reasons.push("manifest_grid_counts_mismatch");
        candleGrids.set(key, timestamps);
        if (timestamps.length > 0 && timestampsValid) {
          coverage = {
            kind: "candle",
            start_ms: timestamps[0],
            end_exclusive_ms: timestamps[timestamps.length - 1] + stepMs,
            complete: grid.complete
          };
        } else {
          coverage = { kind: "candle", start_ms: null, end_exclusive_ms: null, complete: false };
        }
      }
    }

    const required = requiredKeys.has(key);
    const result = {
      key,
      symbol,
      data_type: dataType,
      interval: datasetInterval,
      required,
      valid: reasons.length === 0,
      reasons,
      row_count: dataset.rows.length,
      coverage
    };
    audited.push(result);
    if (reasons.length > 0) {
      const failure = { key, required, reasons };
      (required ? failures : optionalFailures).push(failure);
    }
  }

  for (const key of requiredKeys) {
    if (!seen.has(key)) failures.push({ key, required: true, reason: "required_dataset_missing" });
  }

  const alignment = [];
  for (const dataType of requiredDataTypes.filter(type => !eventTypes.has(type))) {
    const referenceSymbol = symbols[0];
    const referenceKey = datasetKey(referenceSymbol, dataType, interval);
    const reference = candleGrids.get(referenceKey);
    for (const symbol of symbols.slice(1)) {
      const key = datasetKey(symbol, dataType, interval);
      const candidate = candleGrids.get(key);
      const comparison = reference && candidate
        ? compareTimestampGrids(reference, candidate)
        : { aligned: false, mismatch_count: null, mismatch_samples: [], reason: "grid_missing" };
      alignment.push({ data_type: dataType, reference_symbol: referenceSymbol, symbol, ...comparison });
      if (!comparison.aligned) failures.push({ key, required: true, reason: "cross_symbol_grid_mismatch" });
    }
  }

  const requiredCandleKeys = [...requiredKeys].filter(key => {
    const dataType = key.split("/")[1];
    return !eventTypes.has(dataType);
  });
  const availableRequiredGrids = requiredCandleKeys
    .map(key => ({ key, timestamps: candleGrids.get(key) }))
    .filter(item => item.timestamps);
  let commonTimestamps = availableRequiredGrids.length === 0
    ? []
    : [...availableRequiredGrids[0].timestamps];
  for (const item of availableRequiredGrids.slice(1)) {
    const candidate = new Set(item.timestamps);
    commonTimestamps = commonTimestamps.filter(timestamp => candidate.has(timestamp));
  }
  commonTimestamps.sort((a, b) => a - b);
  const coverageSegments = [];
  for (const timestamp of commonTimestamps) {
    const last = coverageSegments[coverageSegments.length - 1];
    if (!last || timestamp !== last.end_exclusive_ms) {
      coverageSegments.push({
        start_ms: timestamp,
        end_exclusive_ms: timestamp + stepMs,
        timestamp_count: 1
      });
    } else {
      last.end_exclusive_ms += stepMs;
      last.timestamp_count += 1;
    }
  }
  const coverageIntersection = requiredCandleKeys.length === 0 ? null : {
    expected_dataset_count: requiredCandleKeys.length,
    included_dataset_count: availableRequiredGrids.length,
    common_timestamp_count: commonTimestamps.length,
    segments: coverageSegments,
    full_requested_range: requiredCandleKeys.length === availableRequiredGrids.length
      && coverageSegments.length === 1
      && coverageSegments[0].start_ms === startMs
      && coverageSegments[0].end_exclusive_ms === endMs
      && commonTimestamps.length === (endMs - startMs) / stepMs
  };
  const requiredEventTypes = eventDataTypes.filter(dataType => requiredDataTypes.includes(dataType));
  const requiredEventKeys = new Set(symbols.flatMap(symbol =>
    requiredEventTypes.map(dataType => datasetKey(symbol, dataType, null))));
  const requiredEventCount = requiredEventKeys.size;
  const auditedRequiredEvents = audited.filter(item => item.required && eventTypes.has(item.data_type));
  const eventCoverageVerified = requiredEventCount === 0 ? null
    : auditedRequiredEvents.length === requiredEventCount
      && !failures.some(failure => requiredEventKeys.has(failure.key))
      && auditedRequiredEvents.every(item => item.valid && item.coverage?.historical_coverage_verified === true);

  return {
    exchange,
    market_type: marketType,
    interval,
    requested_range: { start_ms: startMs, end_exclusive_ms: endMs, semantics: "[start, end)" },
    required_dataset_count: requiredKeys.size,
    audited_dataset_count: audited.length,
    complete: failures.length === 0,
    failures,
    optional_failures: optionalFailures,
    datasets: audited,
    cross_symbol_alignment: alignment,
    candle_coverage_intersection: coverageIntersection,
    event_coverage_requires_independent_evidence: eventDataTypes.length > 0,
    event_coverage_verified: eventCoverageVerified
  };
}
