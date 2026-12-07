import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import vm from "node:vm";
import {
  parseDecimal as parseDecimalExact,
  decimalCompare as decimalCompareExact,
  decimalSum as decimalSumExact,
  decimalEqual as decimalEqualExact,
  isDecimalString as isDecimalStringExact
} from "../../domain/trading/market-data/decimal.mjs";
import {
  normalizeBybitCandle, auditTimestampGrid, areNonNegativeDecimals,
  isDecimalInRange, isValidFundingRate
} from "../../domain/trading/market-data/quality.mjs";
import { createZip32, buildLegacyBundleFiles } from "../../domain/trading/market-data/export.mjs";
import { aggregate15mTo1h } from "../../domain/trading/market-data/aggregation.mjs";

const source = await readFile(new URL("./historical-data-bundle.js", import.meta.url), "utf8");
const artifactSource = await readFile(new URL("./bundle-artifact.mjs", import.meta.url), "utf8");

function loadFunction(startMarker, endMarker, name, request) {
  const start = source.indexOf(startMarker);
  const end = source.indexOf(endMarker, start);
  assert.notEqual(start, -1, "function start marker exists");
  assert.notEqual(end, -1, "function end marker exists");
  const code = source.slice(start, end) + `\nglobalThis.testFunction = ${name};`;
  const context = { request, utc: (value) => new Date(value).toISOString(), sleep: async () => {}, SYMBOL: "BTCUSDT", isDecimalString: isDecimalStringExact, normalizeBybitCandle, auditTimestampGrid, isValidFundingRate };
  vm.runInNewContext(code, context);
  return context.testFunction;
}

test("candles uses the supplied dataset range for pagination and validation", async () => {
  const calls = [];
  const candles = loadFunction("async function candles(", "async function funding(", "candles",
    async (_endpoint, params) => { calls.push(params); return []; });
  const result = await candles("LAST_PRICE", { api: "15", name: "15m", ms: 900000 }, 900000, 1800000, () => {});
  assert.equal(calls.length, 1);
  assert.equal(calls[0].start, "900000");
  assert.equal(calls[0].end, "1799999");
  assert.equal(result.expected, 1);
});

test("funding uses the supplied dataset range for pagination and validation", async () => {
  const calls = [];
  const funding = loadFunction("async function funding(", "function aggregate15m(", "funding",
    async (_endpoint, params) => { calls.push(params); return []; });
  const result = await funding(900000, 1800000, () => {});
  assert.equal(calls.length, 1);
  assert.equal(calls[0].startTime, "900000");
  assert.equal(calls[0].endTime, "1799999");
  assert.equal(result.rows.length, 0);
});

test("shared ZIP32 builder creates a valid archive with all supplied files", () => {
  const files = [
    { name: "one.csv", content: "a,b\\n1,2" },
    { name: "one-manifest.json", content: '{"ok":true}' },
    { name: "bundle-manifest.json", content: '{"files":2}' }
  ];
  const archive = createZip32(files, { timestamp: new Date("2026-12-07T12:34:56Z") });
  const view = new DataView(archive.buffer, archive.byteOffset, archive.byteLength);
  assert.equal(view.getUint32(0, true), 0x04034b50);
  let offset = 0;
  const decoded = [];
  for (const expected of files) {
    assert.equal(view.getUint32(offset, true), 0x04034b50);
    const nameLength = view.getUint16(offset + 26, true);
    const extraLength = view.getUint16(offset + 28, true);
    const size = view.getUint32(offset + 18, true);
    const nameStart = offset + 30;
    const name = new TextDecoder().decode(archive.slice(nameStart, nameStart + nameLength));
    const dataStart = nameStart + nameLength + extraLength;
    const content = new TextDecoder().decode(archive.slice(dataStart, dataStart + size));
    decoded.push({ name, content });
    offset = dataStart + size;
    assert.equal(name, expected.name);
    assert.equal(content, expected.content);
  }
  assert.equal(view.getUint32(offset, true), 0x02014b50);
  const endOffset = archive.length - 22;
  assert.equal(view.getUint32(endOffset, true), 0x06054b50);
  assert.equal(view.getUint16(endOffset + 10, true), files.length);
  assert.equal(decoded.length, files.length);
});

test("shared legacy Bundle builder exports five CSVs, five manifests, two snapshots and the bundle manifest", () => {
  const requiredKeys = [["LAST_PRICE", "15m"], ["LAST_PRICE", "1h"], ["MARK_PRICE", "15m"], ["MARK_PRICE", "1h"], ["FUNDING_RATE", "funding"]];
  const datasets = Array.from({ length: 13 }, (_, index) => ({
    price_type: requiredKeys[index]?.[0] ?? "INDEX_PRICE",
    interval: requiredKeys[index]?.[1] ?? "15m",
    filename: `BTCUSDT_dataset_${index}.csv`,
    csv: `timestamp\\n${index}`,
    manifest: { row_count: 1 }
  }));
  const snapshots = {
    instrumentMetadata: { content: '{"snapshot_type":"current_at_retrieval"}' },
    riskLimit: { content: '{"snapshot_type":"current_at_retrieval"}' }
  };
  const files = buildLegacyBundleFiles(datasets, snapshots, '{"datasets":5}');
  assert.equal(files.length, 29);
  assert.equal(buildLegacyBundleFiles(datasets.slice(0, 5), snapshots, "{}").length, 13);
  assert.equal(files[0].name, "BTCUSDT_dataset_0.csv");
  assert.equal(files[1].name, "BTCUSDT_dataset_0-manifest.json");
  assert.equal(files[26].name, "instrument-metadata.json");
  assert.equal(files[27].name, "risk-limit.json");
  assert.equal(files[28].name, "BTCUSDT_historical_bundle_manifest.json");
  assert.throws(() => buildLegacyBundleFiles(datasets, {}, "{}"), /оба текущих снимка/);
  assert.throws(() => buildLegacyBundleFiles(datasets.map(({ filename, ...item }) => item), snapshots, "{}"), /имя CSV-файла/);
});

test("legacy real Bybit Last Price hour regression vector remains exact", () => {
  const startTime = Date.parse("2026-11-29T13:00:00Z");
  const candles = [
    ["58930.6", "59029.4", "58824", "58866", "430.022", "25348350.8449"],
    ["58866", "60019.4", "58850", "59773.9", "6038.777", "360036486.5665"],
    ["59773.9", "60091.1", "59525.6", "59547.1", "2262.913", "135236615.0667"],
    ["59547.1", "59689.8", "59360.3", "59651", "1471.855", "87615068.0812"]
  ];
  const rows = candles.map((values, index) => ({
    timestamp_ms: startTime + index * 900000,
    open: values[0], high: values[1], low: values[2], close: values[3],
    base_volume: values[4], quote_volume: values[5], _valid: true
  }));
  const aggregated = aggregate15mTo1h(rows, "LAST_PRICE", "BTCUSDT")[0];
  assert.equal(aggregated.aggregation_valid, "true");
  assert.equal(aggregated.base_volume, "10203.567");
  assert.equal(aggregated.quote_volume, "608236520.5593");
  assert.equal(decimalEqualExact(aggregated.quote_volume, "608236520.5593"), true);

  const formerFloatSum = rows.reduce((sum, row) => sum + Number(row.quote_volume), 0);
  assert.ok(Math.abs(formerFloatSum - Number("608236520.5593")) > 1e-8);
});

test("legacy loader delegates artifact assembly and hashing to shared domain contracts", () => {
  assert.match(source, /sha256Hex/);
  assert.match(source, /buildLegacyBundleArtifact/);
  assert.match(artifactSource, /compareTimestampGrids/);
  assert.match(artifactSource, /timestamp_alignment_audit/);
  assert.match(artifactSource, /sha256Hex/);
  assert.doesNotMatch(source, /crypto\.subtle\.digest\("SHA-256"/);
  assert.doesNotMatch(source, /csv\.split\("\\r\\n"\)/);
});

test("Bundle has ZIP-only combined export and no share-link workflow", async () => {
  const html = await readFile(new URL("../../../tools/historical-data-bundle/index.html", import.meta.url), "utf8");
  assert.match(html, /Скачать весь Bundle одним ZIP-файлом|Загрузить полный пакет/);
  assert.doesNotMatch(html, /общей ссылкой|sharePanel|shareUrl|copyShare|retryShare/i);
  assert.doesNotMatch(source, /createShare|sharePayload|SHARE=/);
  assert.match(source, /Скачать весь Bundle одним ZIP-файлом/);
  assert.doesNotMatch(source, /Скачать общий Manifest пакета/);
});

test("parseDateRange converts inclusive UTC calendar dates to one half-open range", () => {
  const start = source.indexOf("function parseDateRange(");
  const end = source.indexOf("\nconst utc=", start);
  assert.notEqual(start, -1);
  assert.notEqual(end, -1);
  const context = { Date, DAY: 86400000 };
  vm.runInNewContext(source.slice(start, end) + "\nglobalThis.testParseDateRange = parseDateRange;", context);
  const range = context.testParseDateRange("2025-01-01", "2025-01-02", Date.parse("2025-01-04T12:00:00Z"));
  assert.equal(range.start, Date.parse("2025-01-01T00:00:00Z"));
  assert.equal(range.end, Date.parse("2025-01-03T00:00:00Z"));
  assert.throws(() => context.testParseDateRange("2025-02-30", "2025-03-01", Date.parse("2025-03-03T00:00:00Z")));
  assert.throws(() => context.testParseDateRange("2025-01-03", "2025-01-02", Date.parse("2025-01-04T00:00:00Z")));
  assert.throws(() => context.testParseDateRange("2025-01-01", "2025-01-04", Date.parse("2025-01-04T12:00:00Z")), /полностью завершённые/);
});

test("Bundle UI exposes arbitrary UTC date inputs and snapshot caveat", async () => {
  const html = await readFile(new URL("../../../tools/historical-data-bundle/index.html", import.meta.url), "utf8");
  assert.match(html, /id="startDate" type="date"/);
  assert.match(html, /id="endDate" type="date"/);
  assert.match(html, /текущие снимки на момент получения, а не исторические значения/);
  assert.doesNotMatch(html, /id="days"|value="365"/);
});

test("metadata snapshots are explicitly current and retain endpoint response pages", async () => {
  const start = source.indexOf("async function currentSnapshot(");
  const end = source.indexOf("\nasync function loadCurrentSnapshots(", start);
  assert.notEqual(start, -1);
  assert.notEqual(end, -1);
  const context = {
    SYMBOL: "BTCUSDT",
    hash: async value => "sha256:" + value.length,
    requestPayload: async (_endpoint, params) => ({
      retCode: 0,
      result: { list: [{ symbol: "BTCUSDT" }], nextPageCursor: params.cursor ? "" : "next" }
    })
  };
  vm.runInNewContext(source.slice(start, end) + "\nglobalThis.testCurrentSnapshot = currentSnapshot;", context);
  const snapshot = await context.testCurrentSnapshot("risk-limit", { category: "linear", symbol: "BTCUSDT" }, "Risk Limit");
  const parsed = JSON.parse(snapshot.content);
  assert.equal(parsed.snapshot_type, "current_at_retrieval");
  assert.equal(parsed.historical_values_for_requested_range, false);
  assert.equal(parsed.pages.length, 2);
  assert.match(parsed.endpoint, /risk-limit/);
  assert.match(snapshot.sha256, /^sha256:/);
});

test("Bundle shell stylesheet cache key matches the current CSS and fills the workspace", async () => {
  const html = await readFile(new URL("../../../index.html", import.meta.url), "utf8");
  const css = await readFile(new URL("../../design-sistem/historical-data-bundle.css", import.meta.url), "utf8");
  const stylesheet = html.match(/href="([^"]*historical-data-bundle\.css\?v=([^"]+))"/);
  const cssVersion = css.match(/\/\* Version: ([^*]+) \*\//);
  assert.ok(stylesheet, "Bundle stylesheet is loaded by the SPA entry point");
  assert.ok(cssVersion, "Bundle stylesheet declares its version");
  assert.equal(stylesheet[2], cssVersion[1].trim(), "entry point cache key must match stylesheet version");
  assert.match(css, /\.historical-bundle-shell\s*\{[^}]*display:flex/s);
  assert.match(css, /\.historical-bundle-frame\s*\{[^}]*width:100%[^}]*flex:1 1 auto/s);
});


test("date inputs are constrained to their responsive grid cells", async () => {
  const html = await readFile(new URL("../../../tools/historical-data-bundle/index.html", import.meta.url), "utf8");
  const css = await readFile(new URL("../../design-sistem/historical-data-bundle.css", import.meta.url), "utf8");
  assert.ok(html.includes('<div class="date-field"><label for="startDate">') && html.includes('<input id="startDate" type="date"'));
  assert.ok(html.includes('<div class="date-field"><label for="endDate">') && html.includes('<input id="endDate" type="date"'));
  assert.ok(css.includes(".history-bundle .card{box-sizing:border-box"));
  assert.ok(css.includes(".history-bundle .date-field{width:100%;min-width:0;overflow:hidden}"));
  assert.ok(css.includes("input[type=date]{display:block;width:100%;max-width:100%;min-width:0;"));
  assert.ok(css.includes("-webkit-appearance:none;appearance:none"));
  assert.ok(css.includes("@media(max-width:620px){") && css.includes(".date-range{grid-template-columns:minmax(0,1fr)}"));
});


test("Open Interest and Long/Short Ratio paginate independently and audit the expected 15m grid", async () => {
  const start = source.indexOf("async function auxiliarySeries(");
  const end = source.indexOf("\nfunction aggregate15m(", start);
  assert.notEqual(start, -1);
  assert.notEqual(end, -1);
  const calls = [];
  const pages = [
    { result: { list: [
      { timestamp: "900000", openInterest: "-10.0", singleOpenInterest: "5.0" },
      { timestamp: "1800000", openInterest: "11.0", singleOpenInterest: "5.5" }
    ], nextPageCursor: "page-2" } },
    { result: { list: [
      { timestamp: "2700000", openInterest: "12.0", singleOpenInterest: "6.0" },
      { timestamp: "3600000", openInterest: "13.0", singleOpenInterest: "6.5" }
    ], nextPageCursor: "" } }
  ];
  const context = {
    AUXILIARY: [{ type: "OPEN_INTEREST", endpoint: "open-interest", periodKey: "intervalTime", limit: 200 }],
    SYMBOL: "BTCUSDT",
    requestPayload: async (endpoint, params) => { calls.push({ endpoint, params }); return pages.shift(); },
    sleep: async () => {},
    utc: value => new Date(value).toISOString(),
    isDecimalString: isDecimalStringExact,
    decimalCompare: decimalCompareExact,
    areNonNegativeDecimals,
    isDecimalInRange
  };
  vm.runInNewContext(source.slice(start, end) + "\nglobalThis.testAuxiliarySeries = auxiliarySeries;", context);
  const result = await context.testAuxiliarySeries("OPEN_INTEREST", { name: "15m", ms: 900000 }, 900000, 4500000, () => {});
  assert.equal(calls.length, 2);
  assert.equal(calls[0].endpoint, "open-interest");
  assert.equal(calls[0].params.intervalTime, "15min");
  assert.equal(calls[1].params.cursor, "page-2");
  assert.equal(result.pages, 2);
  assert.equal(result.expected, 4);
  assert.equal(result.missing, 0);
  assert.equal(result.rows.length, 4);
  assert.equal(result.invalid, 1);
  assert.equal(result.rows[0].quality_status, "invalid");
});


test("Index and Premium Index use their dedicated public Kline endpoints", async () => {
  const calls = [];
  const candles = loadFunction("async function candles(", "async function funding(", "candles",
    async (endpoint, params) => { calls.push({ endpoint, params }); return []; });
  for (const [type, expected] of [["INDEX_PRICE", "index-price-kline"], ["PREMIUM_INDEX_PRICE", "premium-index-price-kline"]]) {
    await candles(type, { name: "15m", api: "15", ms: 900000 }, 900000, 1800000, () => {});
    assert.equal(calls.at(-1).endpoint, expected);
  }
});

test("Long/Short Account Ratio uses its own period contract and cursor pagination", async () => {
  const start = source.indexOf("async function auxiliarySeries(");
  const end = source.indexOf("\nfunction aggregate15m(", start);
  const calls = [];
  const pages = [
    { result: { list: [{ timestamp: "3600000", buyRatio: "1.01", sellRatio: "-0.01" }], nextPageCursor: "ratio-next" } },
    { result: { list: [{ timestamp: "7200000", buyRatio: "0.48", sellRatio: "0.52" }], nextPageCursor: "" } }
  ];
  const context = {
    AUXILIARY: [{ type: "LONG_SHORT_RATIO", endpoint: "account-ratio", periodKey: "period", limit: 500 }],
    SYMBOL: "BTCUSDT",
    requestPayload: async (endpoint, params) => { calls.push({ endpoint, params }); return pages.shift(); },
    sleep: async () => {},
    utc: value => new Date(value).toISOString(),
    isDecimalString: isDecimalStringExact,
    decimalCompare: decimalCompareExact,
    areNonNegativeDecimals,
    isDecimalInRange
  };
  vm.runInNewContext(source.slice(start, end) + "\nglobalThis.testAuxiliarySeries = auxiliarySeries;", context);
  const result = await context.testAuxiliarySeries("LONG_SHORT_RATIO", { name: "1h", ms: 3600000 }, 3600000, 10800000, () => {});
  assert.equal(calls.length, 2);
  assert.equal(calls[0].endpoint, "account-ratio");
  assert.equal(calls[0].params.period, "1h");
  assert.equal(calls[0].params.limit, "500");
  assert.equal(calls[1].params.cursor, "ratio-next");
  assert.equal(result.expected, 2);
  assert.equal(result.missing, 0);
  assert.equal(result.invalid, 1);
  assert.equal(result.rows[0].quality_status, "invalid");
});


test("Premium Index Price accepts negative OHLC values while preserving OHLC ordering", async () => {
  const start = source.indexOf("async function candles(");
  const end = source.indexOf("\nasync function funding(", start);
  const calls = [];
  const context = {
    request: async (endpoint, params) => { calls.push({ endpoint, params }); return [["900000", "-0.001", "-0.0005", "-0.002", "-0.0015"]]; },
    utc: value => new Date(value).toISOString(),
    SYMBOL: "BTCUSDT",
    sleep: async () => {},
    isDecimalString: value => /^-?\d+(?:\.\d+)?$/.test(String(value)),
    decimalCompare: (a, b) => {
      const left = Number(a), right = Number(b);
      return left < right ? -1 : left > right ? 1 : 0;
    },
    normalizeBybitCandle,
    auditTimestampGrid,
    areNonNegativeDecimals,
    isDecimalInRange,
    isValidFundingRate
  };
  vm.runInNewContext(source.slice(start, end) + "\nglobalThis.testCandles = candles;", context);
  const result = await context.testCandles("PREMIUM_INDEX_PRICE", { name: "15m", api: "15", ms: 900000 }, 900000, 1800000, () => {});
  assert.equal(calls[0].endpoint, "premium-index-price-kline");
  assert.equal(result.rows.length, 1);
  assert.equal(result.rows[0]._valid, true);
  assert.equal(result.invalid, 0);
});


test("funding rejects malformed rate values in its quality counters", async () => {
  const calls = [];
  const funding = loadFunction("async function funding(", "async function auxiliarySeries(", "funding",
    async (_endpoint, params) => {
      calls.push(params);
      return calls.length === 1
        ? [{ fundingRateTimestamp: "900000", fundingRate: "not-a-decimal" }, { fundingRateTimestamp: "1800000", fundingRate: "0.0001" }]
        : [];
    });
  const result = await funding(900000, 2700000, () => {});
  assert.equal(result.rows.length, 2);
  assert.equal(result.invalid, 1);
  assert.equal(result.rows[0].rate_valid, "false");
  assert.equal(result.rows[1].rate_valid, "true");
});


test("legacy Bundle delegates candle panel audits and artifact creation to tested modules", () => {
  assert.match(source, /buildLegacyBundleArtifact/);
  assert.match(source, /const artifact=await buildLegacyBundleArtifact/);
  assert.match(artifactSource, /auditLegacyBundlePanels/);
  assert.match(artifactSource, /requiredDataTypes:\s*\["LAST_PRICE",\s*"MARK_PRICE"\]/);
  assert.match(artifactSource, /dataset_panel_audits:\s*panelAudits/);
  assert.match(artifactSource, /funding_coverage:\s*fundingCoverage/);
  assert.match(artifactSource, /quality_warnings:\s*qualityWarnings/);
  assert.match(artifactSource, /buildLegacyBundleFiles\(items,\s*snapshots/);
  assert.match(artifactSource, /createZip32\(bundleFiles/);
  assert.doesNotMatch(source, /eventDataTypes:\["FUNDING_RATE"\]/);
});

test("legacy Bundle delegates decimal, candle quality and manifest contracts to the shared domain", () => {
  assert.match(source, /from "\.\.\/\.\.\/domain\/trading\/market-data\/decimal\.mjs/);
  assert.match(source, /from "\.\.\/\.\.\/domain\/trading\/market-data\/quality\.mjs/);
  assert.match(source, /from "\.\.\/\.\.\/domain\/trading\/market-data\/manifest\.mjs/);
  assert.match(source, /from "\.\.\/\.\.\/domain\/trading\/market-data\/export\.mjs/);
  assert.match(source, /from "\.\.\/\.\.\/domain\/trading\/market-data\/aggregation\.mjs/);
  assert.match(source, /aggregate15mTo1h\(data\.rows,type,SYMBOL\)/);
  assert.match(source, /const csv=serializeCsv;/);
  assert.match(artifactSource, /buildLegacyBundleFiles\(items,\s*snapshots/);
  assert.match(artifactSource, /createZip32\(bundleFiles/);
  assert.doesNotMatch(source, /function zipBundle\(files\)/);
  assert.match(source, /function parseDecimal\(value\)\{return parseDecimalExact\(value\);\}/);
  assert.match(source, /normalizeBybitCandle\(raw/);
  assert.match(source, /auditTimestampGrid\(rows\.map/);
  assert.match(source, /areNonNegativeDecimals\(\[item\.openInterest,item\.singleOpenInterest\]\)/);
  assert.match(source, /isDecimalInRange\(item\.buyRatio,"0","1"\)/);
  assert.match(source, /isValidFundingRate\(item\.fundingRate\)/);
  assert.match(source, /applyManifestContract\(manifest/);
  assert.match(artifactSource, /buildBundleManifest\(/);
});
