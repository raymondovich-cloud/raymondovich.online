/* Version: 1.0.0 */
/* Updated: 2026-12-07 */
import { buildBundleManifest } from "../../domain/trading/market-data/manifest.mjs";
import { buildLegacyBundleFiles, createZip32 } from "../../domain/trading/market-data/export.mjs";
import { sha256Hex } from "../../domain/trading/market-data/sha256.mjs";
import { compareTimestampGrids } from "../../domain/trading/market-data/consistency.mjs";
import { auditLegacyBundlePanels, summarizeFundingCoverage } from "./panel-adapter.mjs";

const utc = value => new Date(value).toISOString().replace(".000Z", "Z");

function getRows(item) {
  return Array.isArray(item?.rows) ? item.rows : [];
}

/**
 * Assemble the exact legacy Bundle manifest and ZIP from already-normalized
 * datasets. This function performs no network or DOM work and is independently
 * testable with deterministic fixtures.
 */
export async function buildLegacyBundleArtifact({
  items,
  snapshots,
  startMs,
  endMs,
  symbol,
  frames,
  exchange = "Bybit",
  marketType = "linear",
  optionalFailures = [],
  retrievedAt = new Date().toISOString(),
  zipTimestamp = new Date(retrievedAt)
}) {
  if (!Array.isArray(items) || !Array.isArray(optionalFailures)) {
    throw new TypeError("items and optionalFailures must be arrays");
  }
  if (!Number.isSafeInteger(startMs) || !Number.isSafeInteger(endMs) || startMs >= endMs) {
    throw new TypeError("A valid non-empty UTC range is required");
  }
  if (typeof symbol !== "string" || !symbol) throw new TypeError("symbol is required");
  if (typeof retrievedAt !== "string" || !Number.isFinite(Date.parse(retrievedAt))) {
    throw new TypeError("retrievedAt must be a valid UTC timestamp");
  }

  const panelAudits = auditLegacyBundlePanels({
    items, frames, exchange, marketType, symbol, startMs, endMs,
    requiredDataTypes: ["LAST_PRICE", "MARK_PRICE"]
  });
  const panelOptionalFailures = panelAudits.flatMap(panel =>
    panel.optional_failures.map(failure => ({ source: "panel:" + panel.interval, ...failure })));
  const panelRequiredFailures = panelAudits.flatMap(panel =>
    panel.failures.map(failure => ({ source: "panel:" + panel.interval, ...failure })));

  const fundingItem = items.find(item => item?.manifest?.data_type === "FUNDING_RATE");
  const fundingCoverage = summarizeFundingCoverage(fundingItem);
  const qualityWarnings = fundingCoverage.historical_coverage_verified ? [] : [{
    dataset: "FUNDING_RATE",
    code: "funding_historical_coverage_unverified",
    message: "Integrity of returned Funding events does not prove complete historical event coverage."
  }];

  const last = items.find(item => item?.manifest?.data_type === "LAST_PRICE" && item.manifest.interval === "15m");
  const mark = items.find(item => item?.manifest?.data_type === "MARK_PRICE" && item.manifest.interval === "15m");
  const lastMarkAudit = last && mark
    ? compareTimestampGrids(getRows(last).map(row => row.timestamp_ms), getRows(mark).map(row => row.timestamp_ms))
    : { aligned: false, reason: "required_dataset_missing", reference_count: last ? getRows(last).length : 0, candidate_count: mark ? getRows(mark).length : 0, mismatch_count: null, mismatch_samples: [] };
  const timestampAlignment = { last_mark: lastMarkAudit.aligned };
  const timestampAlignmentAudit = { last_mark: lastMarkAudit };

  for (const dataType of ["INDEX_PRICE", "PREMIUM_INDEX_PRICE"]) {
    const candidate = items.find(item => item?.manifest?.data_type === dataType && item.manifest.interval === "15m");
    if (candidate && last) {
      const audit = compareTimestampGrids(getRows(last).map(row => row.timestamp_ms), getRows(candidate).map(row => row.timestamp_ms));
      timestampAlignment["last_" + dataType.toLowerCase()] = audit.aligned;
      timestampAlignmentAudit["last_" + dataType.toLowerCase()] = audit;
    } else {
      timestampAlignment["last_" + dataType.toLowerCase()] = null;
    }
  }

  const payloadFiles = [];
  for (const item of items) {
    payloadFiles.push(
      { name: item.filename, content: item.csv },
      { name: item.filename.replace(/\.csv$/, "-manifest.json"), content: JSON.stringify(item.manifest, null, 2) }
    );
  }
  payloadFiles.push(
    { name: "instrument-metadata.json", content: snapshots?.instrumentMetadata?.content },
    { name: "risk-limit.json", content: snapshots?.riskLimit?.content }
  );

  const bundleManifest = {
    schema_version: 3,
    symbol,
    range: {
      start: utc(startMs),
      end: utc(endMs),
      semantics: "[start,end)",
      end_date_selection: "inclusive UTC calendar date; stored end is exclusive"
    },
    retrieved_at: retrievedAt,
    last_mark_timestamp_alignment: lastMarkAudit.aligned,
    timestamp_alignment: timestampAlignment,
    timestamp_alignment_audit: timestampAlignmentAudit,
    dataset_panel_audits: panelAudits,
    funding_coverage: fundingCoverage,
    quality_warnings: qualityWarnings,
    optional_failures: [...optionalFailures, ...panelOptionalFailures],
    datasets: items.map(item => ({
      price_type: item.price_type ?? item.manifest.data_type,
      interval: item.interval ?? item.manifest.interval,
      manifest: item.manifest
    })),
    snapshots: {
      instrument_metadata: {
        filename: "instrument-metadata.json",
        snapshot_type: "current_at_retrieval",
        retrieved_at: snapshots?.instrumentMetadata?.retrieved_at,
        endpoint: snapshots?.instrumentMetadata?.endpoint,
        sha256: snapshots?.instrumentMetadata?.sha256,
        historical_values_for_requested_range: false
      },
      risk_limit: {
        filename: "risk-limit.json",
        snapshot_type: "current_at_retrieval",
        retrieved_at: snapshots?.riskLimit?.retrieved_at,
        endpoint: snapshots?.riskLimit?.endpoint,
        sha256: snapshots?.riskLimit?.sha256,
        historical_values_for_requested_range: false
      }
    },
    files: await Promise.all(payloadFiles.map(async file => ({
      filename: file.name,
      sha256: await sha256Hex(file.content)
    })))
  };

  const bundleIndex = buildBundleManifest({
    retrievedAt: bundleManifest.retrieved_at,
    datasets: items.map(item => item.manifest),
    snapshots: [snapshots.instrumentMetadata, snapshots.riskLimit].map(snapshot => ({
      endpoint: snapshot.endpoint,
      retrieved_at: snapshot.retrieved_at,
      sha256: snapshot.sha256
    })),
    failures: [...optionalFailures, ...panelOptionalFailures, ...panelRequiredFailures]
  });
  bundleManifest.dataset_count = bundleIndex.dataset_count;
  bundleManifest.failures = bundleIndex.failures;

  const bundleManifestText = JSON.stringify(bundleManifest, null, 2);
  const bundleFiles = buildLegacyBundleFiles(items, snapshots, bundleManifestText);
  const archive = createZip32(bundleFiles, { timestamp: zipTimestamp });

  return {
    bundleManifest,
    bundleManifestText,
    bundleFiles,
    archive,
    panelAudits,
    panelComplete: panelAudits.every(panel => panel.complete),
    panelOptionalFailures,
    panelRequiredFailures,
    fundingCoverage,
    qualityWarnings,
    timestampAlignment,
    timestampAlignmentAudit,
    lastMarkAligned: lastMarkAudit.aligned
  };
}
