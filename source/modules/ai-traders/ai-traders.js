/* Version: 1.0.2 */
/* Updated: 2026-12-05 */

import { accountProfileMarkup, bindAccountProfile } from "../account-profile.js?v=1.0.1";
import { bottomNavigationMarkup } from "../bottom-navigation.js?v=1.0.0";

export function renderAiTraders(container, user, onSignOut) {
  container.innerHTML = `
    <div class="ai-traders-shell">
      <header class="ai-traders-header">
        <a class="ai-traders-brand" href="/#home" aria-label="Raymondovich">RAYMONDOVICH</a>
        <div class="ai-traders-account">
          ${accountProfileMarkup()}
          <button class="ai-traders-signout" type="button" data-sign-out>Выйти</button>
        </div>
      </header>

      <section class="ai-traders-content" aria-labelledby="ai-traders-title">
        <div class="ai-traders-eyebrow">RAYMONDOVICH / TRADING</div>
        <h1 id="ai-traders-title">AI Traders</h1>
        <p class="ai-traders-description">
          Исследование, разработка и проверка торговых стратегий.
        </p>

        <article class="ai-traders-card">
          <div class="ai-traders-card-top">
            <span class="ai-traders-status-dot" aria-hidden="true"></span>
            <span>Рабочая область доступна</span>
          </div>
          <h2>Разработка торговой системы</h2>
          <p>
            Исследование исторических рыночных данных, подготовка датасетов и последующая проверка торговых гипотез.
          </p>
          <div class="ai-traders-mode">RESEARCH · BACKTEST</div>
          <a class="ai-traders-tool-link" href="/#market-data-downloader">Открыть Bybit Market Data Downloader <span aria-hidden="true">→</span></a>
        </article>

        <p class="ai-traders-safety-note">
          Реальная торговля и отправка ордеров отключены. Не добавляйте API-ключи биржи в браузер.
        </p>
      </section>
      ${bottomNavigationMarkup()}
    </div>
  `;

  bindAccountProfile(container, user);
  container.querySelector("[data-sign-out]").addEventListener("click", onSignOut);
}
