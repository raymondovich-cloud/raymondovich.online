/* Version: 1.0.0 */
/* Updated: 2026-12-07 */

function requireString(value, field) {
  if (typeof value !== "string" || value.length === 0) throw new TypeError(field + " is required");
  return value;
}

/**
 * Build a stable dataset manifest. Hashes must be calculated over the exact
 * exported bytes by the caller; this function never invents or recomputes them.
 */
export function buildDatasetManifest(input) {
  const exchange = requireString(input.exchange, "exchange");
  const marketType = requireString(input.marketType, "marketType");
  const symbol = requireString(input.symbol, "symbol");
  const dataType = requireString(input.dataType, "dataType");
  const start = requireString(input.start, "start");
  const end = requireString(input.end, "end");
  const retrievedAt = requireString(input.retrievedAt, "retrievedAt");
  const csvSha256 = requireString(input.csvSha256, "csvSha256");
  if (!/^[a-f0-9]{64}$/i.test(csvSha256)) throw new TypeError("csvSha256 must be a SHA-256 hex digest");
  const utcIso = value => {
    if (!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d{3})?Z$/.test(value)) return false;
    const parsed = Date.parse(value);
    if (!Number.isFinite(parsed)) return false;
    const canonical = new Date(parsed).toISOString();
    return canonical === value || canonical.replace(".000Z", "Z") === value;
  };
  if (!utcIso(start) || !utcIso(end) || Date.parse(start) >= Date.parse(end)) {
    throw new TypeError("Manifest range must be a valid non-empty ISO-8601 UTC range");
  }
  if (!utcIso(retrievedAt)) throw new TypeError("retrievedAt must be an ISO-8601 UTC timestamp");
  if (!Number.isSafeInteger(input.rowCount) || input.rowCount < 0) {
    throw new TypeError("rowCount must be a non-negative safe integer");
  }
  const quality = input.quality;
  if (!quality || typeof quality !== "object" || typeof quality.complete !== "boolean") {
    throw new TypeError("quality.complete is required");
  }
  return {
    schema_version: 1,
    exchange,
    market_type: marketType,
    symbol,
    data_type: dataType,
    interval: input.interval ?? null,
    endpoint: requireString(input.endpoint, "endpoint"),
    range_semantics: "[start, end)",
    requested_start: start,
    requested_end: end,
    retrieved_at: retrievedAt,
    row_count: input.rowCount,
    quality: { ...quality },
    csv_sha256: csvSha256
  };
}

/**
 * Build a bundle index from already-built dataset manifests and snapshots.
 * Dataset order is retained as selected by the user; no cross-exchange merge occurs.
 */
export function buildBundleManifest({ retrievedAt, datasets, snapshots = [], failures = [] }) {
  requireString(retrievedAt, "retrievedAt");
  const parsedRetrievedAt = Date.parse(retrievedAt);
  const canonicalRetrievedAt = Number.isFinite(parsedRetrievedAt) ? new Date(parsedRetrievedAt).toISOString() : "";
  if (!canonicalRetrievedAt || (canonicalRetrievedAt !== retrievedAt && canonicalRetrievedAt.replace(".000Z", "Z") !== retrievedAt)) {
    throw new TypeError("retrievedAt must be a valid ISO-8601 UTC timestamp");
  }
  if (!Array.isArray(datasets) || datasets.length === 0) throw new TypeError("At least one dataset manifest is required");
  if (!Array.isArray(snapshots) || !Array.isArray(failures)) throw new TypeError("snapshots and failures must be arrays");
  for (const dataset of datasets) {
    if (!dataset || !/^[a-f0-9]{64}$/i.test(String(dataset.csv_sha256 || ""))) {
      throw new TypeError("Every dataset must contain a valid csv_sha256");
    }
  }
  return {
    schema_version: 1,
    retrieved_at: retrievedAt,
    dataset_count: datasets.length,
    datasets: datasets.map(dataset => ({ ...dataset })),
    snapshots: snapshots.map(snapshot => ({ ...snapshot })),
    failures: failures.map(failure => ({ ...failure }))
  };
}
