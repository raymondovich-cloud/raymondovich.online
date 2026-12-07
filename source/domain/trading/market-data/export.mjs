/* Version: 1.0.0 */
/* Updated: 2026-12-07 */

/**
 * CSV serialization and legacy ZIP32 packaging.
 * This module has no DOM, network, or provider dependencies.
 */

function escapeCsvCell(value) {
  const text = String(value ?? "");
  return /[",\n\r]/.test(text) ? '"' + text.replace(/"/g, '""') + '"' : text;
}

/** Preserve the legacy CSV contract: header first, CRLF rows, empty nulls. */
export function serializeCsv(columns, rows) {
  if (!Array.isArray(columns) || columns.length === 0
    || !columns.every(column => typeof column === "string" && column.length > 0)) {
    throw new TypeError("CSV columns must be a non-empty array of names");
  }
  if (!Array.isArray(rows)) throw new TypeError("CSV rows must be an array");
  const header = columns.join(",");
  return [header, ...rows.map(row => {
    if (!row || typeof row !== "object" || Array.isArray(row)) {
      throw new TypeError("Every CSV row must be an object");
    }
    return columns.map(column => escapeCsvCell(row[column])).join(",");
  })].join("\r\n");
}

function validateZipEntryName(name) {
  if (typeof name !== "string" || name.length === 0 || name.startsWith("/")
    || name.includes("\\") || /^[a-zA-Z]:/.test(name)
    || name.split("/").some(part => part === ".." || part === "." || part === "")
    || /[\u0000-\u001f\u007f]/.test(name)) {
    throw new TypeError("Unsafe ZIP entry name");
  }
}

function toBytes(content, encoder) {
  if (typeof content === "string") return encoder.encode(content);
  if (content instanceof Uint8Array) return content;
  throw new TypeError("ZIP entry content must be a string or Uint8Array");
}

function crc32(bytes) {
  let crc = 0xffffffff;
  for (const byte of bytes) {
    crc ^= byte;
    for (let bit = 0; bit < 8; bit += 1) {
      crc = (crc >>> 1) ^ ((crc & 1) ? 0xedb88320 : 0);
    }
  }
  return (crc ^ 0xffffffff) >>> 0;
}

/**
 * Build an uncompressed ZIP32 archive. ZIP64 is deliberately unsupported;
 * oversize inputs fail explicitly rather than silently truncating headers.
 */
export function createZip32(files, { timestamp = new Date() } = {}) {
  if (!Array.isArray(files) || files.length === 0 || files.length > 0xffff) {
    throw new TypeError("ZIP32 requires between 1 and 65535 entries");
  }
  if (!(timestamp instanceof Date) || !Number.isFinite(timestamp.getTime())) {
    throw new TypeError("ZIP timestamp must be a valid Date");
  }
  const year = timestamp.getFullYear();
  if (year < 1980 || year > 2107) throw new RangeError("ZIP32 timestamp year must be 1980–2107");

  const encoder = new TextEncoder();
  const local = [];
  const central = [];
  const names = new Set();
  let offset = 0;
  const time = (timestamp.getHours() << 11) | (timestamp.getMinutes() << 5) | (timestamp.getSeconds() >> 1);
  const date = ((year - 1980) << 9) | ((timestamp.getMonth() + 1) << 5) | timestamp.getDate();
  const put16 = (view, position, value) => view.setUint16(position, value, true);
  const put32 = (view, position, value) => view.setUint32(position, value, true);

  for (const file of files) {
    if (!file || typeof file !== "object") throw new TypeError("Invalid ZIP entry");
    validateZipEntryName(file.name);
    if (names.has(file.name)) throw new TypeError("Duplicate ZIP entry name: " + file.name);
    names.add(file.name);
    const name = encoder.encode(file.name);
    if (name.length > 0xffff) throw new RangeError("ZIP entry name exceeds ZIP32 limit");
    const data = toBytes(file.content, encoder);
    if (data.length > 0xffffffff) throw new RangeError("ZIP entry content exceeds ZIP32 limit");
    const crc = crc32(data);

    const localHeader = new Uint8Array(30 + name.length);
    const localView = new DataView(localHeader.buffer);
    put32(localView, 0, 0x04034b50);
    put16(localView, 4, 20);
    put16(localView, 6, 0x0800);
    put16(localView, 8, 0);
    put16(localView, 10, time);
    put16(localView, 12, date);
    put32(localView, 14, crc);
    put32(localView, 18, data.length);
    put32(localView, 22, data.length);
    put16(localView, 26, name.length);
    put16(localView, 28, 0);
    localHeader.set(name, 30);
    local.push(localHeader, data);

    const directory = new Uint8Array(46 + name.length);
    const directoryView = new DataView(directory.buffer);
    put32(directoryView, 0, 0x02014b50);
    put16(directoryView, 4, 20);
    put16(directoryView, 6, 20);
    put16(directoryView, 8, 0x0800);
    put16(directoryView, 10, 0);
    put16(directoryView, 12, time);
    put16(directoryView, 14, date);
    put32(directoryView, 16, crc);
    put32(directoryView, 20, data.length);
    put32(directoryView, 24, data.length);
    put16(directoryView, 28, name.length);
    put16(directoryView, 30, 0);
    put16(directoryView, 32, 0);
    put16(directoryView, 34, 0);
    put16(directoryView, 36, 0);
    put32(directoryView, 38, 0);
    put32(directoryView, 42, offset);
    directory.set(name, 46);
    central.push(directory);

    offset += localHeader.length + data.length;
    if (offset > 0xffffffff) throw new RangeError("ZIP32 local data exceeds 4 GiB");
  }

  const centralSize = central.reduce((sum, item) => sum + item.length, 0);
  if (centralSize > 0xffffffff || offset + centralSize + 22 > 0xffffffff) {
    throw new RangeError("ZIP32 archive exceeds 4 GiB");
  }
  const end = new Uint8Array(22);
  const endView = new DataView(end.buffer);
  put32(endView, 0, 0x06054b50);
  put16(endView, 4, 0);
  put16(endView, 6, 0);
  put16(endView, 8, files.length);
  put16(endView, 10, files.length);
  put32(endView, 12, centralSize);
  put32(endView, 16, offset);
  put16(endView, 20, 0);

  const parts = [...local, ...central, end];
  const total = parts.reduce((sum, part) => sum + part.length, 0);
  const archive = new Uint8Array(total);
  let cursor = 0;
  for (const part of parts) {
    archive.set(part, cursor);
    cursor += part.length;
  }
  return archive;
}

/** Construct the unchanged legacy BTCUSDT Bundle ZIP entry layout. */
export function buildLegacyBundleFiles(items, snapshots, bundleManifestText) {
  if (!Array.isArray(items)) throw new TypeError("Bundle datasets must be an array");
  const files = [];
  for (const item of items) {
    if (!item || typeof item.filename !== "string" || !item.filename.endsWith(".csv")) {
      throw new TypeError("У датасета отсутствует корректное имя CSV-файла");
    }
    if (typeof item.csv !== "string" || !item.manifest || typeof item.manifest !== "object") {
      throw new TypeError("Датасет не содержит CSV или Manifest: " + item.filename);
    }
    files.push(
      { name: item.filename, content: item.csv },
      { name: item.filename.replace(/\.csv$/, "-manifest.json"), content: JSON.stringify(item.manifest, null, 2) }
    );
  }
  if (items.length < 5 || items.length > 13) {
    throw new RangeError("Bundle должен содержать от пяти обязательных до 13 доступных датасетов");
  }
  const required = new Set([
    "LAST_PRICE:15m", "LAST_PRICE:1h", "MARK_PRICE:15m", "MARK_PRICE:1h", "FUNDING_RATE:funding"
  ]);
  const available = new Set(items.map(item => item.price_type + ":" + item.interval));
  for (const key of required) {
    if (!available.has(key)) throw new Error("В Bundle отсутствует обязательный набор " + key);
  }
  if (!snapshots?.instrumentMetadata || !snapshots?.riskLimit
    || typeof snapshots.instrumentMetadata.content !== "string"
    || typeof snapshots.riskLimit.content !== "string") {
    throw new Error("Для Bundle обязательны оба текущих снимка: Instrument Metadata и Risk Limit");
  }
  if (typeof bundleManifestText !== "string") throw new TypeError("Bundle manifest must be serialized text");
  files.push(
    { name: "instrument-metadata.json", content: snapshots.instrumentMetadata.content },
    { name: "risk-limit.json", content: snapshots.riskLimit.content },
    { name: "BTCUSDT_historical_bundle_manifest.json", content: bundleManifestText }
  );
  return files;
}
