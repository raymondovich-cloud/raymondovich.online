/* Version: 1.3.0 */
/* Updated: 2026-12-05 */

export function bottomNavigationMarkup(activeRoute = "") {
  const marketActive = activeRoute === "market-data-downloader";
  const markActive = activeRoute === "mark-price-downloader";
  const bundleActive = activeRoute === "historical-data-bundle";
  return `
    <nav class="workspace-bottom-nav" aria-label="Инструменты рыночных данных">
      <a class="workspace-bottom-nav__item${marketActive ? " is-active" : ""}"
        href="/#market-data-downloader"${marketActive ? ' aria-current="page"' : ""}>
        <svg viewBox="0 0 24 24" aria-hidden="true">
          <path d="M4 19V5M4 19h16"></path>
          <rect x="7" y="11" width="3" height="5" rx="1"></rect>
          <rect x="12" y="7" width="3" height="9" rx="1"></rect>
          <rect x="17" y="4" width="3" height="12" rx="1"></rect>
        </svg>
        <span class="workspace-bottom-nav__label">Market Data</span>
      </a>
      <a class="workspace-bottom-nav__item${markActive ? " is-active" : ""}"
        href="/#mark-price-downloader"${markActive ? ' aria-current="page"' : ""}>
        <svg viewBox="0 0 24 24" aria-hidden="true">
          <path d="M3 12h4l2.2-6 4.1 12 2.2-6H21"></path>
        </svg>
        <span class="workspace-bottom-nav__label">Mark Price</span>
      </a>
      <a class="workspace-bottom-nav__item${bundleActive ? " is-active" : ""}"
        href="/#historical-data-bundle"${bundleActive ? ' aria-current="page"' : ""}>
        <svg viewBox="0 0 24 24" aria-hidden="true">
          <path d="m12 3 8 4.5v9L12 21l-8-4.5v-9L12 3Z"></path>
          <path d="m4.5 7.8 7.5 4.3 7.5-4.3M12 12.1V21"></path>
        </svg>
        <span class="workspace-bottom-nav__label">Bundle</span>
      </a>
    </nav>
  `;
}
