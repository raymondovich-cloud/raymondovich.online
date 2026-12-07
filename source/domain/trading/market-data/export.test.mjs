import test from "node:test";
import assert from "node:assert/strict";
import {
  serializeCsv, createZip32, buildLegacyBundleFiles
} from "./export.mjs";

function readZipEntries(archive) {
  const view = new DataView(archive.buffer, archive.byteOffset, archive.byteLength);
  const decoder = new TextDecoder();
  const entries = [];
  let offset = 0;
  while (view.getUint32(offset, true) === 0x04034b50) {
    const nameLength = view.getUint16(offset + 26, true);
    const extraLength = view.getUint16(offset + 28, true);
    const size = view.getUint32(offset + 18, true);
    const nameStart = offset + 30;
    const name = decoder.decode(archive.slice(nameStart, nameStart + nameLength));
    const dataStart = nameStart + nameLength + extraLength;
    entries.push({ name, content: decoder.decode(archive.slice(dataStart, dataStart + size)) });
    offset = dataStart + size;
  }
  return entries;
}

test("CSV serializer preserves legacy CRLF, quoting, escaping and empty values", () => {
  const csv = serializeCsv(["timestamp", "note", "value"], [
    { timestamp: "1", note: 'alpha,"beta"', value: null },
    { timestamp: "2", note: "line 1\nline 2", value: "0.00000000000000001" }
  ]);
  assert.equal(csv, 'timestamp,note,value\r\n1,"alpha,""beta""",\r\n2,"line 1\nline 2",0.00000000000000001');
  assert.throws(() => serializeCsv([], []), /columns/);
  assert.throws(() => serializeCsv(["a"], [null]), /row/);
});

test("ZIP32 emits UTF-8 uncompressed entries and preserves bytes", () => {
  const archive = createZip32([
    { name: "BTCUSDT/свечи.csv", content: "a,b\r\n1,2" },
    { name: "manifest.json", content: new Uint8Array([0, 1, 2, 255]) }
  ], { timestamp: new Date("2026-12-07T12:34:56Z") });
  const entries = readZipEntries(archive);
  assert.equal(entries.length, 2);
  assert.equal(entries[0].name, "BTCUSDT/свечи.csv");
  assert.equal(entries[0].content, "a,b\r\n1,2");
  const eocd = new DataView(archive.buffer, archive.byteOffset, archive.byteLength);
  assert.equal(eocd.getUint32(archive.length - 22, true), 0x06054b50);
  assert.equal(eocd.getUint16(archive.length - 14, true), 2);
});

test("ZIP32 rejects unsafe, duplicate and unsupported entries", () => {
  const timestamp = new Date("2026-12-07T00:00:00Z");
  for (const name of ["../escape.txt", "/absolute.txt", "a\\b.txt", "C:/drive.txt", "a//b.txt"]) {
    assert.throws(() => createZip32([{ name, content: "x" }], { timestamp }), /Unsafe ZIP/);
  }
  assert.throws(() => createZip32([
    { name: "same.txt", content: "1" }, { name: "same.txt", content: "2" }
  ], { timestamp }), /Duplicate/);
  assert.throws(() => createZip32([{ name: "x", content: new ArrayBuffer(1) }], { timestamp }), /Uint8Array/);
  assert.throws(() => createZip32([{ name: "x", content: "x" }], { timestamp: new Date("1979-12-31T00:00:00Z") }), /1980–2107/);
  assert.throws(() => createZip32([], { timestamp }), /between 1 and 65535/);
});

test("legacy Bundle builder preserves required datasets and snapshot filenames", () => {
  const types = [
    ["LAST_PRICE", "15m"], ["LAST_PRICE", "1h"],
    ["MARK_PRICE", "15m"], ["MARK_PRICE", "1h"],
    ["FUNDING_RATE", "funding"]
  ];
  const items = types.map(([price_type, interval]) => ({
    price_type, interval, filename: price_type + "_" + interval + ".csv",
    csv: "timestamp\r\n1", manifest: { data_type: price_type }
  }));
  const files = buildLegacyBundleFiles(items, {
    instrumentMetadata: { content: "{}" }, riskLimit: { content: "{}" }
  }, "{}");
  assert.equal(files.length, 13);
  assert.deepEqual(files.map(file => file.name).slice(-3), [
    "instrument-metadata.json", "risk-limit.json", "BTCUSDT_historical_bundle_manifest.json"
  ]);
  assert.throws(() => buildLegacyBundleFiles(items.slice(1), {
    instrumentMetadata: { content: "{}" }, riskLimit: { content: "{}" }
  }, "{}"), /от пяти обязательных/);
  assert.throws(() => buildLegacyBundleFiles(items, {
    instrumentMetadata: { content: "{}" }
  }, "{}"), /оба текущих снимка/);
});
