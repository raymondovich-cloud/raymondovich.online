/* Version: 1.1.0 */
/* Updated: 2026-12-05 */

import { accountProfileMarkup, bindAccountProfile } from "./account-profile.js?v=1.0.2";

export function workspaceHeaderMarkup({ backHref, backLabel, brand = "RAYMONDOVICH" }) {
  return `
    <header class="workspace-header">
      <div class="workspace-header__navigation">
        <a class="workspace-header__back" href="${backHref}">
          <svg viewBox="0 0 24 24" aria-hidden="true"><path d="m14.5 5-7 7 7 7M8 12h12"/></svg>
          <span>${backLabel}</span>
        </a>
        <span class="workspace-header__brand">${brand}</span>
      </div>
      ${accountProfileMarkup()}
    </header>
  `;
}

export function bindWorkspaceHeader(container, user, onSignOut) {
  bindAccountProfile(container, user, onSignOut);
}
