import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

test("date inputs are constrained to their responsive grid cells", async () => {
  const html = await readFile(new URL("../../../tools/historical-data-bundle/index.html", import.meta.url), "utf8");
  const css = await readFile(new URL("../../design-sistem/historical-data-bundle.css", import.meta.url), "utf8");
  assert.match(html, /<div class="date-field"><label for="startDate">[\s\S]*?<input id="startDate" type="date"/);
  assert.match(html, /<div class="date-field"><label for="endDate">[\s\S]*?<input id="endDate" type="date"/);
  assert.match(css, /\.history-bundle \.card\{box-sizing:border-box/);
  assert.match(css, /\.history-bundle \.date-field\{min-width:0\}/);
  assert.match(css, /input\[type=date\]\{display:block;width:100%;max-width:100%;min-width:0;/);
  assert.match(css, /@media\(max-width:620px\)[\s\S]*?\.date-range\{grid-template-columns:minmax\(0,1fr\)\}/);
});
