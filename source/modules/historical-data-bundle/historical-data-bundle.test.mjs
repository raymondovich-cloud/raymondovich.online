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
