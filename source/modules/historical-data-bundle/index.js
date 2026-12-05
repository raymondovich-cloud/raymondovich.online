/* Version: 1.0.1 */
/* Updated: 2026-12-05 */
import { bottomNavigationMarkup } from "../bottom-navigation.js?v=1.3.0";
import { workspaceHeaderMarkup, bindWorkspaceHeader } from "../workspace-header.js?v=1.2.0";
export function renderHistoricalDataBundle(container, user, onSignOut) {
  container.innerHTML = `
    <div class="historical-bundle-shell">
      ${workspaceHeaderMarkup({ backHref: "/#ai-system-trader" })}
      <iframe class="historical-bundle-frame" src="/tools/historical-data-bundle/" title="Bybit Historical Data Bundle" loading="eager" allow="clipboard-write" sandbox="allow-scripts allow-downloads allow-same-origin"></iframe>
      ${bottomNavigationMarkup("historical-data-bundle")}
    </div>`;
  bindWorkspaceHeader(container, user, onSignOut);
}
