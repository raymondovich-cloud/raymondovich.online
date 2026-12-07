/* Version: 1.0.0 */
/* Updated: 2026-12-07 */
import { auditDatasetPanel } from "../../domain/trading/market-data/panel.mjs";

/**
 * Adapt the legacy single-symbol Bundle item shape to the shared panel audit.
 * Only candle datasets participate in interval grids. Event streams such as
 * Funding are deliberately excluded and retain their independent completeness
 * status in their own manifests.
 */
export function auditLegacyBundlePanels({
  items,
  frames,
  exchange,
  marketType,
  symbol,
  startMs,
  endMs,
  requiredDataTypes
}) {
  if (!Array.isArray(items)) throw new TypeError("items must be an array");
  if (!Array.isArray(frames) || frames.length === 0) throw new TypeError("frames must be a non-empty array");
  if (typeof symbol !== "string" || symbol.length === 0) throw new TypeError("symbol is required");
  const frameNames = frames.map(frame => frame?.name);
  if (frameNames.some(name => typeof name !== "string" || !name)
    || new Set(frameNames).size !== frameNames.length) {
    throw new TypeError("frames must have unique non-empty names");
  }

  return frames.map(frame => {
    if (!Number.isSafeInteger(frame.ms) || frame.ms <= 0) {
      throw new TypeError("frame.ms must be a positive safe integer");
    }
    const datasets = items
      .filter(item => item?.manifest?.interval === frame.name)
      .map(item => ({ manifest: item.manifest, rows: item.rows }));
    return auditDatasetPanel({
      datasets,
      exchange,
      marketType,
      symbols: [symbol],
      startMs,
      endMs,
      interval: frame.name,
      stepMs: frame.ms,
      requiredDataTypes,
      eventDataTypes: []
    });
  });
}

/**
 * Summarize Funding event integrity separately from historical coverage.
 * The legacy downloader currently has no independently verified schedule
 * evidence, so a valid non-empty response must remain unverified.
 */
export function summarizeFundingCoverage(item) {
  if (!item) {
    return {
      status: "missing",
      event_count: 0,
      integrity_valid: false,
      historical_coverage_verified: false,
      reason: "funding_dataset_missing"
    };
  }
  const quality = item.manifest?.quality;
  const eventCount = Array.isArray(item.rows) ? item.rows.length : null;
  const historicalCoverageVerified = quality?.complete === true
    && quality?.historical_coverage_verified === true
    && eventCount > 0;
  return {
    status: historicalCoverageVerified ? "verified" : "unverified",
    event_count: eventCount,
    integrity_valid: quality?.integrity_valid === true,
    historical_coverage_verified: historicalCoverageVerified,
    reason: historicalCoverageVerified ? null : "funding_historical_coverage_unverified"
  };
}
