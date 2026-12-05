/* Version: 1.0.0 */
/* Updated: 2026-12-05 */

export function bottomNavigationMarkup(activeRoute = "") {
  const active = activeRoute === "market-data-downloader";
  return `
    <nav class="workspace-bottom-nav" aria-label="Основная навигация">
      <a class="workspace-bottom-nav__item${active ? " is-active" : ""}"
        href="/#market-data-downloader"${active ? ' aria-current="page"' : ""}>
        <svg viewBox="0 0 24 24" aria-hidden="true">
          <path d="M4 19V5M4 19h16"></path>
          <rect x="7" y="11" width="3" height="5" rx="1"></rect>
          <rect x="12" y="7" width="3" height="9" rx="1"></rect>
          <rect x="17" y="4" width="3" height="12" rx="1"></rect>
        </svg>
        <span class="workspace-bottom-nav__label">Bybit Market Data Downloader</span>
      </a>
    </nav>
  `;
}
