/* Version: 1.2.0 */
/* Updated: 2026-12-05 */
import { accountProfileMarkup, bindAccountProfile } from "./account-profile.js?v=1.0.2";
export function workspaceHeaderMarkup({ backHref }) {
 return `<header class="workspace-header">
 <a class="workspace-header__back" href="${backHref}" aria-label="Назад"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="m14.5 5-7 7 7 7M8 12h12"/></svg></a>
 ${accountProfileMarkup()}</header>`;
}
export function bindWorkspaceHeader(container,user,onSignOut){bindAccountProfile(container,user,onSignOut);}
