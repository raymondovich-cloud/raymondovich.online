/* Version: 1.0.2 */
/* Updated: 2026-12-05 */

export function accountProfileMarkup() {
  return `
    <div class="account-profile">
      <button class="account-profile__trigger" type="button" data-profile-trigger
        aria-label="Открыть профиль" aria-expanded="false" aria-controls="account-profile-panel">
        <svg viewBox="0 0 24 24" aria-hidden="true">
          <circle cx="12" cy="8" r="3.25"></circle>
          <path d="M5.5 19c.45-3.15 2.85-5 6.5-5s6.05 1.85 6.5 5"></path>
        </svg>
      </button>
      <section class="account-profile__panel" id="account-profile-panel" data-profile-panel hidden
        aria-label="Профиль аккаунта">
        <div class="account-profile__heading">Профиль</div>
        <div class="account-profile__row"><span>Имя</span><strong data-profile-first-name>—</strong></div>
        <div class="account-profile__row"><span>Фамилия</span><strong data-profile-last-name>—</strong></div>
        <div class="account-profile__row"><span>Статус</span><strong class="account-profile__role">Администратор</strong></div>
        <div class="account-profile__row account-profile__row--email"><span>Электронная почта</span><strong data-profile-email>—</strong></div>
        <button class="account-profile__signout" type="button" data-profile-signout>Выйти из аккаунта</button>
      </section>
    </div>
  `;
}

export function bindAccountProfile(container, user, onSignOut) {
  const metadata = user?.user_metadata || user?.raw_user_meta_data || {};
  let firstName = metadata.first_name || metadata.firstName || metadata.given_name || "";
  let lastName = metadata.last_name || metadata.lastName || metadata.family_name || "";
  const fullName = metadata.full_name || metadata.fullName || metadata.name || "";
  if ((!firstName || !lastName) && fullName) {
    const parts = String(fullName).trim().split(/\s+/);
    if (!firstName) firstName = parts.shift() || "";
    if (!lastName) lastName = parts.join(" ");
  }

  container.querySelector("[data-profile-first-name]").textContent = firstName || "Не указано";
  container.querySelector("[data-profile-last-name]").textContent = lastName || "Не указано";
  container.querySelector("[data-profile-email]").textContent = user?.email || "Не указана";

  container._accountProfileAbortController?.abort();
  const controller = new AbortController();
  container._accountProfileAbortController = controller;
  const trigger = container.querySelector("[data-profile-trigger]");
  const panel = container.querySelector("[data-profile-panel]");
  const signOut = container.querySelector("[data-profile-signout]");
  signOut?.addEventListener("click", async () => {
    if (!onSignOut || signOut.disabled) return;
    signOut.disabled = true;
    signOut.textContent = "Выходим…";
    try { await onSignOut(); } catch {
      signOut.disabled = false;
      signOut.textContent = "Выйти из аккаунта";
    }
  });
  const close = () => {
    panel.hidden = true;
    trigger.setAttribute("aria-expanded", "false");
  };
  trigger.addEventListener("click", (event) => {
    event.stopPropagation();
    const isOpen = !panel.hidden;
    panel.hidden = isOpen;
    trigger.setAttribute("aria-expanded", String(!isOpen));
  });
  document.addEventListener("click", (event) => {
    if (!event.target.closest(".account-profile")) close();
  }, { signal: controller.signal });
  document.addEventListener("keydown", (event) => {
    if (event.key === "Escape") close();
  }, { signal: controller.signal });
}
