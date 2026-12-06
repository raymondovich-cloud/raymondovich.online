import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

const read = (path) => readFile(new URL(path, import.meta.url), "utf8");

test("successful administrator authentication opens the project directory", async () => {
  const router = await read("../../source/app/router.js");
  assert.match(router, /navigate\(isAdmin \? "projects" : "access-denied", true\)/);
  assert.match(router, /renderProjects\(root, user, onSignOut\)/);
});

test("project directory has no project-specific bottom navigation", async () => {
  const projects = await read("../../source/modules/projects/projects.js");
  assert.match(projects, /href="\/#ai-system-trader"/);
  assert.match(projects, /AI System Trader/);
  assert.doesNotMatch(projects, /Мои проекты|projects-title|brand:/);
  assert.doesNotMatch(projects, /bottomNavigationMarkup/);
});

test("legacy AI Traders route redirects to the renamed project route", async () => {
  const router = await read("../../source/app/router.js");
  assert.match(router, /if \(route === "ai-traders"\)\s*\{\s*navigate\("ai-system-trader", true\)/);
});

test("project workspace contains a non-operational bot placeholder and its own navigation", async () => {
  const project = await read("../../source/modules/ai-traders/ai-traders.js");
  assert.match(project, /AI System Trader/);
  assert.doesNotMatch(project, /Raymondovich Trading|backLabel|brand:/);
  assert.match(project, /Разработка торговой системы/);
  assert.match(project, /disabled aria-describedby="bot-control-note"/);
  assert.match(project, /Telegram-сигналы не отправляются/);
  assert.match(project, /bottomNavigationMarkup\(\)/);
});

test("both data tools remain inside the project and use the shared bottom navigation", async () => {
  const market = await read("../../source/modules/market-data-downloader/index.js");
  const mark = await read("../../source/modules/mark-price-downloader/index.js");
  for (const source of [market, mark]) {
    assert.match(source, /#ai-system-trader/);
    assert.match(source, /bottomNavigationMarkup\(/);
    assert.doesNotMatch(source, /Raymondovich Trading|backLabel|brand:/);
  }
});


test("workspace header contains only an accessible back arrow and the profile control", async () => {
  const header = await read("../../source/modules/workspace-header.js");
  assert.match(header, /aria-label="Назад"/);
  assert.match(header, /accountProfileMarkup\(\)/);
  assert.doesNotMatch(header, /backLabel|brand|workspace-header__brand|<span>/);
});

test("data tool frames are viewport-bounded instead of using oversized fixed heights", async () => {
  const marketCss = await read("../../source/design-sistem/market-data-downloader.css");
  const markCss = await read("../../source/design-sistem/mark-price-downloader.css");
  for (const css of [marketCss, markCss]) {
    assert.match(css, /height:\s*100dvh/);
    assert.match(css, /flex:\s*1 1 auto/);
    assert.match(css, /overflow:\s*hidden/);
    assert.doesNotMatch(css, /height:\s*(1900|2200|2300|2500)px/);
  }
});

test("historical bundle is a protected project route and appears in bottom navigation", async () => {
  const router = await read("../../source/app/router.js");
  const nav = await read("../../source/modules/bottom-navigation.js");
  const module = await read("../../source/modules/historical-data-bundle/index.js");
  assert.match(router, /"historical-data-bundle"/);
  assert.match(router, /renderHistoricalDataBundle\(root, user, onSignOut\)/);
  assert.match(nav, /#historical-data-bundle/);
  assert.match(module, /bottomNavigationMarkup\("historical-data-bundle"\)/);
});


test("all three data navigation items include a matching SVG icon", async () => {
  const nav = await read("../../source/modules/bottom-navigation.js");
  assert.equal((nav.match(/<svg viewBox=/g) || []).length, 3);
  assert.match(nav, /Bundle/);
});


test("live status lines use the same muted gray in all three data tools", async () => {
  const market = await read("../../source/design-sistem/market-data-downloader.css");
  const mark = await read("../../source/design-sistem/mark-price-downloader.css");
  const bundle = await read("../../source/design-sistem/historical-data-bundle.css");
  for (const css of [market, mark, bundle]) assert.match(css, /\.status[^}]*color:\s*#aeb4bf/s);
});


test("data tool stylesheets use refreshed cache keys matching their CSS versions", async () => {
  const rootHtml = await read("../../index.html");
  const cases = [
    ["../../tools/market-data-downloader/index.html", "../../source/design-sistem/market-data-downloader.css", "market-data-downloader.css", "1.0.8"],
    ["../../tools/mark-price-downloader/index.html", "../../source/design-sistem/mark-price-downloader.css", "mark-price-downloader.css", "1.0.4"],
    ["../../tools/historical-data-bundle/index.html", "../../source/design-sistem/historical-data-bundle.css", "historical-data-bundle.css", "1.0.5"]
  ];
  for (const [htmlPath, cssPath, cssFile, version] of cases) {
    const html = await read(htmlPath);
    const css = await read(cssPath);
    assert.ok(html.includes(cssFile + "?v=" + version));
    assert.ok(rootHtml.includes(cssFile + "?v=" + version));
    assert.ok(css.includes("Version: " + version));
    assert.match(css, /\.status[^}]*color:\s*#aeb4bf/s);
  }
});
