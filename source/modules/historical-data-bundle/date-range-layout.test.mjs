import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

test("historical bundle date controls stay inside their grid cells", async () => {
  const html = await readFile(new URL("../../../tools/historical-data-bundle/index.html", import.meta.url), "utf8");
  const css = await readFile(new URL("../../design-sistem/historical-data-bundle.css", import.meta.url), "utf8");

  assert.match(html, /<div class="date-field"><label for="startDate">[\s\S]*?<input id="startDate" type="date"/);
  assert.match(html, /<div class="date-field"><label for="endDate">[\s\S]*?<input id="endDate" type="date"/);
  assert.match(css, /\.date-range\s*\{[^}]*grid-template-columns:repeat\(2,minmax\(0,1fr\)\)/);
  assert.match(css, /\.date-field\s*\{\s*min-width:0\s*\}/);
  assert.match(css, /input\[type=date\]\s*\{[^}]*width:100%[^}]*max-width:100%[^}]*min-width:0/s);
  assert.match(css, /@media\(max-width:620px\)[^{]*\{[^}]*\.date-range\s*\{\s*grid-template-columns:minmax\(0,1fr\)/s);
});
