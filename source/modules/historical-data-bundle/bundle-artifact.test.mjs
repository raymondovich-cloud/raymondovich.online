import test from "node:test";
import assert from "node:assert/strict";
import { buildLegacyBundleArtifact } from "./bundle-artifact.mjs";
import { sha256Hex } from "../../domain/trading/market-data/sha256.mjs";

const startMs = Date.parse("2026-01-01T00:00:00.000Z");
const endMs = startMs + 3600000;
const retrievedAt = "2026-01-02T00:00:00.000Z";
const iso = value => new Date(value).toISOString();

function dataset(dataType, interval) {
  const step = interval === "15m" ? 900000 : interval === "1h" ? 3600000 : null;
  const rows = interval === "funding"
    ? [{ timestamp_ms: startMs + 1000, timestamp: iso(startMs + 1000), symbol: "BTCUSDT", funding_rate: "0.0001" }]
    : Array.from({ length: (endMs - startMs) / step }, (_, i) => ({
      timestamp_ms: startMs + i * step,
      timestamp: iso(startMs + i * step),
      symbol: "BTCUSDT",
      interval,
      data_type: dataType,
      open: "100", high: "102", low: "99", close: "101"
    }));
  const csv = "timestamp_ms\r\n" + rows.map(row => row.timestamp_ms).join("\r\n");
  const manifest = {
    schema_version: 1,
    exchange: "Bybit",
    market_type: "linear",
    symbol: "BTCUSDT",
    data_type: dataType,
    interval: interval === "funding" ? null : interval,
    endpoint: "/v5/market/test",
    range_semantics: "[start, end)",
    requested_start: iso(startMs),
    requested_end: iso(endMs),
    retrieved_at: retrievedAt,
    row_count: rows.length,
    quality: {
      expected: interval === "funding" ? null : rows.length,
      received: rows.length,
      missing: interval === "funding" ? null : 0,
      duplicates: 0,
      invalid: 0,
      out_of_range: 0,
      complete: interval !== "funding",
      ...(interval === "funding" ? { integrity_valid: true } : {})
    },
    csv_sha256: '0'.repeat(64)
  };
  return {
    key: "BTCUSDT " + dataType + " " + interval,
    filename: "BTCUSDT_" + dataType.toLowerCase() + "_" + interval + ".csv",
    symbol: "BTCUSDT",
    interval,
    price_type: dataType,
    rows,
    csv,
    manifest
  };
}

const frames = [{ name: "15m", ms: 900000 }, { name: "1h", ms: 3600000 }];
const snapshots = {
  instrumentMetadata: {
    content: '{"snapshot_type":"current_at_retrieval","symbol":"BTCUSDT"}',
    retrieved_at: retrievedAt,
    endpoint: "/v5/market/instruments-info",
    sha256: "a".repeat(64)
  },
  riskLimit: {
    content: '{"snapshot_type":"current_at_retrieval","symbol":"BTCUSDT"}',
    retrieved_at: retrievedAt,
    endpoint: "/v5/market/risk-limit",
    sha256: "b".repeat(64)
  }
};

async function buildFixtureItems() {
  const definitions = [
    ["LAST_PRICE", "15m"], ["LAST_PRICE", "1h"],
    ["MARK_PRICE", "15m"], ["MARK_PRICE", "1h"],
    ["FUNDING_RATE", "funding"]
  ];
  const items = [];
  for (const [type, interval] of definitions) {
    const item = dataset(type, interval);
    item.manifest.csv_sha256 = await sha256Hex(item.csv);
    items.push(item);
  }
  return items;
}

function readZipEntries(archive) {
  const view = new DataView(archive.buffer, archive.byteOffset, archive.byteLength);
  const decoder = new TextDecoder();
  const entries = new Map();
  let offset = 0;
  while (offset + 4 <= archive.length && view.getUint32(offset, true) === 0x04034b50) {
    const nameLength = view.getUint16(offset + 26, true);
    const extraLength = view.getUint16(offset + 28, true);
    const size = view.getUint32(offset + 18, true);
    const nameStart = offset + 30;
    const name = decoder.decode(archive.slice(nameStart, nameStart + nameLength));
    const dataStart = nameStart + nameLength + extraLength;
    entries.set(name, archive.slice(dataStart, dataStart + size));
    offset = dataStart + size;
  }
  assert.equal(view.getUint32(offset, true), 0x02014b50, "central directory follows local entries");
  return entries;
}

test("Bundle artifact assembles auditable manifest, file hashes and ZIP payload", async () => {
  const items = await buildFixtureItems();
  const result = await buildLegacyBundleArtifact({
    items, snapshots, startMs, endMs, symbol: "BTCUSDT", frames,
    retrievedAt, zipTimestamp: new Date(retrievedAt)
  });

  assert.equal(result.panelComplete, true);
  assert.equal(result.lastMarkAligned, true);
  assert.equal(result.fundingCoverage.status, "unverified");
  assert.equal(result.fundingCoverage.integrity_valid, true);
  assert.equal(result.fundingCoverage.historical_coverage_verified, false);
  assert.equal(result.qualityWarnings[0].code, "funding_historical_coverage_unverified");
  assert.equal(result.bundleManifest.dataset_count, 5);
  assert.equal(result.bundleManifest.datasets.length, 5);
  assert.equal(result.bundleFiles.length, 13);

  const entries = readZipEntries(result.archive);
  assert.equal(entries.size, 13);
  const bundleManifestName = "BTCUSDT_historical_bundle_manifest.json";
  assert.ok(entries.has(bundleManifestName));
  const zipManifest = JSON.parse(new TextDecoder().decode(entries.get(bundleManifestName)));
  assert.equal(zipManifest.dataset_count, 5);
  assert.equal(zipManifest.funding_coverage.historical_coverage_verified, false);
  assert.equal(zipManifest.files.length, 12);

  for (const file of zipManifest.files) {
    assert.ok(entries.has(file.filename), "ZIP contains " + file.filename);
    assert.equal(await sha256Hex(entries.get(file.filename)), file.sha256, "hash matches " + file.filename);
  }
});

test("Bundle artifact preserves panel failures and does not claim missing Last/Mark alignment", async () => {
  const items = await buildFixtureItems();
  const mark15 = items.find(item => item.price_type === "MARK_PRICE" && item.interval === "15m");
  mark15.rows.pop();
  const result = await buildLegacyBundleArtifact({
    items, snapshots, startMs, endMs, symbol: "BTCUSDT", frames,
    retrievedAt, zipTimestamp: new Date(retrievedAt)
  });
  assert.equal(result.panelComplete, false);
  assert.equal(result.lastMarkAligned, false);
  assert.equal(result.timestampAlignmentAudit.last_mark.mismatch_count, 1);
  assert.equal(result.timestampAlignmentAudit.last_mark.aligned, false);
  assert.ok(result.panelRequiredFailures.length > 0);
});
