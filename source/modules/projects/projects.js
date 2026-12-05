/* Version: 1.0.0 */
/* Updated: 2026-12-05 */

import { workspaceHeaderMarkup, bindWorkspaceHeader } from "../workspace-header.js?v=1.1.0";

export function renderProjects(container, user, onSignOut) {
  container.innerHTML = `
    <div class="projects-shell">
      ${workspaceHeaderMarkup({
        backHref: "/#home",
        backLabel: "Raymondovich",
        brand: "Мои проекты",
      })}

      <main class="projects-content" aria-labelledby="projects-title">
        <p class="projects-eyebrow">RAYMONDOVICH / WORKSPACE</p>
        <h1 id="projects-title">Мои проекты</h1>
        <p class="projects-description">Выберите проект, чтобы перейти к его рабочей области.</p>

        <a class="project-card" href="/#ai-system-trader">
          <span class="project-card__icon" aria-hidden="true">
            <svg viewBox="0 0 24 24">
              <path d="M4 18.5V5.5M4 18.5h16M7 15l3-4 3 2 4-6"></path>
              <circle cx="17" cy="7" r="1.5"></circle>
            </svg>
          </span>
          <span class="project-card__body">
            <span class="project-card__eyebrow">TRADING SYSTEM / RESEARCH</span>
            <strong>AI System Trader</strong>
            <span class="project-card__description">Разработка и аналитика торговой системы для фьючерсного рынка.</span>
          </span>
          <svg class="project-card__arrow" viewBox="0 0 24 24" aria-hidden="true">
            <path d="m9 5 7 7-7 7"></path>
          </svg>
        </a>
      </main>
    </div>
  `;

  bindWorkspaceHeader(container, user, onSignOut);
}
