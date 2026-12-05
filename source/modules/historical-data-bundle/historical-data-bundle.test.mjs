import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import vm from "node:vm";

const source = await readFile(new URL("./historical-data-bundle.js", import.meta.url), "utf8");

function loadFunction(startMarker, endMarker, name, request) {
  const start = source.indexOf(startMarker);
  const end = source.indexOf(endMarker, start);
  assert.notEqual(start, -1, "function start marker exists");
  assert.notEqual(end, -1, "function end marker exists");
  const code = source.slice(start, end) + `\nglobalThis.testFunction = ${name};`;
  const context = { request, utc: (value) => new Date(value).toISOString(), sleep: async () => {}, SYMBOL: "BTCUSDT" };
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

test("zipBundle creates a valid ZIP archive with all supplied files", () => {
  const start = source.indexOf("function zipBundle(");
  const end = source.indexOf("\nasync function request(", start);
  assert.notEqual(start, -1);
  assert.notEqual(end, -1);
  const context = { TextEncoder, TextDecoder, Uint8Array, DataView, Date };
  vm.runInNewContext(source.slice(start, end) + "\nglobalThis.testZipBundle = zipBundle;", context);
  const files = [
    { name: "one.csv", content: "a,b\n1,2" },
    { name: "one-manifest.json", content: '{"ok":true}' },
    { name: "bundle-manifest.json", content: '{"files":2}' }
  ];
  const archive = context.testZipBundle(files);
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


test("buildBundleFiles exports five CSVs, five manifests and the bundle manifest", () => {
  const start = source.indexOf("function buildBundleFiles(");
  const end = source.indexOf("\\nasync function request(", start);
  assert.notEqual(start, -1);
  assert.notEqual(end, -1);
  const context = {};
  vm.runInNewContext(source.slice(start, end) + "\\nglobalThis.testBuildBundleFiles = buildBundleFiles;", context);
  const datasets = Array.from({ length: 5 }, (_, index) => ({
    filename: `BTCUSDT_dataset_${index}.csv`,
    csv: `timestamp\\n${index}`,
    manifest: { row_count: 1 }
  }));
  const files = context.testBuildBundleFiles(datasets, '{"datasets":5}');
  assert.equal(files.length, 11);
  assert.equal(files[0].name, "BTCUSDT_dataset_0.csv");
  assert.equal(files[1].name, "BTCUSDT_dataset_0-manifest.json");
  assert.equal(files[10].name, "BTCUSDT_historical_bundle_manifest.json");
  assert.throws(() => context.testBuildBundleFiles(datasets.map(({ filename, ...item }) => item), "{}"), /имя CSV-файла/);
});
