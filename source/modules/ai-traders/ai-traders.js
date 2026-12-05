/* Version: 1.1.0 */
/* Updated: 2026-12-05 */

import { bottomNavigationMarkup } from "../bottom-navigation.js?v=1.1.0";
import { workspaceHeaderMarkup, bindWorkspaceHeader } from "../workspace-header.js?v=1.1.0";

export function renderAiTraders(container, user, onSignOut) {
  container.innerHTML = `
    <div class="ai-traders-shell">
      ${workspaceHeaderMarkup({
        backHref: "/#projects",
        backLabel: "Мои проекты",
        brand: "Raymondovich Trading",
      })}

      <main class="ai-traders-content" aria-labelledby="ai-traders-title">
        <div class="ai-traders-eyebrow">RAYMONDOVICH / TRADING</div>
        <h1 id="ai-traders-title">AI System Trader</h1>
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
          <div class="ai-traders-bot-control">
            <div>
              <span class="ai-traders-bot-status">Бот не запущен</span>
              <p id="bot-control-note">Управление пока не подключено. Telegram-сигналы не отправляются.</p>
            </div>
            <button class="ai-traders-bot-toggle" type="button" disabled aria-describedby="bot-control-note">
              Включить бота
            </button>
          </div>
        </article>

        <p class="ai-traders-safety-note">
          Реальная торговля и отправка ордеров отключены. Не добавляйте API-ключи биржи в браузер.
        </p>
      </main>
      ${bottomNavigationMarkup()}
    </div>
  `;

  bindWorkspaceHeader(container, user, onSignOut);
}
