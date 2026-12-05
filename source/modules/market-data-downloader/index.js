/* Version: 1.0.5 */
/* Updated: 2026-12-05 */

import { bottomNavigationMarkup } from "../bottom-navigation.js?v=1.1.0";
import { workspaceHeaderMarkup, bindWorkspaceHeader } from "../workspace-header.js?v=1.1.0";

export function renderMarketDataDownloader(container, user, onSignOut) {
  container.innerHTML = `
    <div class="market-downloader-shell">
      ${workspaceHeaderMarkup({
        backHref: "/#ai-system-trader",
        backLabel: "AI System Trader",
        brand: "Raymondovich Trading",
      })}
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
  bindWorkspaceHeader(container, user, onSignOut);
}
