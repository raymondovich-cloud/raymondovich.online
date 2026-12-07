import test from "node:test";
import assert from "node:assert/strict";
import { webcrypto } from "node:crypto";
import { sha256Hex } from "./sha256.mjs";

test("SHA-256 matches the standard UTF-8 known-answer vector", async () => {
  assert.equal(
    await sha256Hex("abc", webcrypto),
    "ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad"
  );
});

test("SHA-256 hashes exact BOM and CRLF bytes without normalization", async () => {
  const csv = "\uFEFFtimestamp,value\r\n1,2";
  const bytes = new TextEncoder().encode(csv);
  assert.equal(await sha256Hex(csv, webcrypto), await sha256Hex(bytes, webcrypto));
  assert.notEqual(await sha256Hex(csv, webcrypto), await sha256Hex("timestamp,value\n1,2", webcrypto));
});

test("SHA-256 rejects coercion and reports unavailable Web Crypto", async () => {
  await assert.rejects(() => sha256Hex(123, webcrypto), /string or Uint8Array/);
  await assert.rejects(() => sha256Hex("abc", {}), /unavailable/);
});
