/* Version: 1.0.0 */
/* Updated: 2026-12-05 */

export function renderMarketDataDownloader(container, user, onSignOut) {
  const identity = user?.email || "Аккаунт Raymondovich";
  container.innerHTML = `
    <div class="market-downloader-shell">
      <header class="market-downloader-shell__header">
        <a class="market-downloader-shell__brand" href="/#ai-traders">RAYMONDOVICH / AI TRADERS</a>
        <div class="market-downloader-shell__account">
          <span class="market-downloader-shell__identity"></span>
          <a class="market-downloader-shell__back" href="/#ai-traders">К инструментам</a>
          <button class="market-downloader-shell__signout" type="button" data-sign-out>Выйти</button>
        </div>
      </header>
      <iframe
        class="market-downloader-frame"
        src="/tools/market-data-downloader/"
        title="Bybit Market Data Downloader"
        loading="eager"
        allow="clipboard-write"
        sandbox="allow-scripts allow-downloads allow-same-origin"
      ></iframe>
    </div>
  `;
  container.querySelector(".market-downloader-shell__identity").textContent = identity;
  container.querySelector("[data-sign-out]").addEventListener("click", onSignOut);
}
