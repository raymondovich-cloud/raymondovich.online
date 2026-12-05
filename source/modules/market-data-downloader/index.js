/* Version: 1.0.2 */
/* Updated: 2026-12-05 */

import { accountProfileMarkup, bindAccountProfile } from "../account-profile.js?v=1.0.1";
import { bottomNavigationMarkup } from "../bottom-navigation.js?v=1.0.0";

export function renderMarketDataDownloader(container, user, onSignOut) {
  container.innerHTML = `
    <div class="market-downloader-shell">
      <header class="market-downloader-shell__header">
        <a class="market-downloader-shell__brand" href="/#ai-traders">RAYMONDOVICH / AI TRADERS</a>
        <div class="market-downloader-shell__account">
          ${accountProfileMarkup()}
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
      ${bottomNavigationMarkup("market-data-downloader")}
    </div>
  `;
  bindAccountProfile(container, user);
  container.querySelector("[data-sign-out]").addEventListener("click", onSignOut);
}
