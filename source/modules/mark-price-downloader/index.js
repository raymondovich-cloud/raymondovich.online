/* Version: 1.0.3 */
/* Updated: 2026-12-05 */

import { bottomNavigationMarkup } from "../bottom-navigation.js?v=1.3.0";
import { workspaceHeaderMarkup, bindWorkspaceHeader } from "../workspace-header.js?v=1.2.0";

export function renderMarkPriceDownloader(container, user, onSignOut) {
  container.innerHTML = `
    <div class="mark-price-downloader-shell">
      ${workspaceHeaderMarkup({ backHref: "/#ai-system-trader" })}
      <iframe
        class="mark-price-downloader-frame"
        src="/tools/mark-price-downloader/"
        title="Bybit Mark Price Downloader"
        loading="eager"
        allow="clipboard-write"
        sandbox="allow-scripts allow-downloads allow-same-origin"
      ></iframe>
      ${bottomNavigationMarkup("mark-price-downloader")}
    </div>
  `;
  bindWorkspaceHeader(container, user, onSignOut);
}
