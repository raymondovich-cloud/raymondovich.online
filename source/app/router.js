/* Version: 1.5.0 */
/* Updated: 2026-12-05 */

/**
 * Hash-based SPA router for raymondovich.online.
 * Public routes: #home, #login, #login/forgot-password.
 * Protected routes: #projects, #ai-system-trader and project tools.
 * Legacy #ai-traders redirects to #ai-system-trader.
 */

import { supabaseAuth } from "../infrastructure/auth/supabase-auth.js?v=1.1.1";
import { renderProjects } from "../modules/projects/projects.js?v=1.0.0";
import { renderAiTraders } from "../modules/ai-traders/ai-traders.js?v=1.1.0";
import { renderMarketDataDownloader } from "../modules/market-data-downloader/index.js?v=1.0.5";
import { renderMarkPriceDownloader } from "../modules/mark-price-downloader/index.js?v=1.0.1";
import { renderHistoricalDataBundle } from "../modules/historical-data-bundle/index.js?v=1.0.0";

const root = document.querySelector("#application-root");
let routeVersion = 0;

function routeName() {
  return window.location.hash.replace(/^#/, "") || "home";
}

function navigate(route, replace = false) {
  const target = `#${route}`;
  if (replace) window.history.replaceState(null, "", target);
  else window.location.hash = target;
  void renderRoute();
}

function homeMarkup() {
  return `
    <header class="public-site-header">
      <a class="public-site-brand" href="/#home" aria-label="Raymondovich — главная">RAYMONDOVICH</a>
      <a class="public-placeholder__login" href="/#login">Войти в аккаунт</a>
    </header>
    <main class="public-placeholder" aria-labelledby="page-title">
      <p class="public-placeholder__brand">RAYMONDOVICH.ONLINE</p>
      <h1 id="page-title">Сайт в разработке</h1>
    </main>
  `;
}

function loginMarkup(recovery = false) {
  return `
    <main class="auth-page">
      <section class="auth-panel" aria-labelledby="auth-title">
        <a class="auth-brand" href="/#home">RAYMONDOVICH</a>
        <h1 class="auth-heading" id="auth-title">${recovery ? "Восстановление доступа" : "Вход в аккаунт"}</h1>
        <p class="auth-description">${recovery
          ? "Укажите электронную почту аккаунта. Ссылка для восстановления будет отправлена на неё."
          : "Используйте тот же логин или электронную почту и пароль, что и на raymondovich.ru."}</p>
        <p class="auth-message" data-auth-message role="status" aria-live="polite" hidden></p>
        <form class="auth-form" data-auth-form data-mode="${recovery ? "recovery" : "login"}" novalidate>
          ${recovery
            ? '<label class="auth-field"><span>Электронная почта</span><input name="email" type="email" autocomplete="email" maxlength="254" required></label>'
            : '<label class="auth-field"><span>Логин или электронная почта</span><input name="identifier" type="text" autocomplete="username" maxlength="254" required></label><label class="auth-field"><span>Пароль</span><input name="password" type="password" autocomplete="current-password" maxlength="256" required></label>'}
          <button class="auth-submit" type="submit">${recovery ? "Отправить ссылку" : "Войти"}</button>
        </form>
        <nav class="auth-links" aria-label="Действия аккаунта">
          ${recovery
            ? '<a href="/#login">Вернуться ко входу</a>'
            : '<a href="/#login/forgot-password">Не помню пароль</a><a href="https://raymondovich.ru/" rel="noopener">Создать аккаунт</a>'}
        </nav>
        <a class="auth-home-link" href="/#home">На главную</a>
      </section>
    </main>
  `;
}

function deniedMarkup(user) {
  return `
    <main class="auth-page">
      <section class="auth-panel" aria-labelledby="denied-title">
        <a class="auth-brand" href="/#home">RAYMONDOVICH</a>
        <h1 class="auth-heading" id="denied-title">Доступ ограничен</h1>
        <p class="auth-description">Вы вошли в аккаунт Raymondovich, но AI System Trader доступен только администратору экосистемы.</p>
        <p class="auth-message" data-account-message role="status" aria-live="polite"></p>
        <div class="auth-form">
          <button class="auth-submit" type="button" data-sign-out>Выйти из аккаунта</button>
        </div>
        <a class="auth-home-link" href="/#home">На главную</a>
      </section>
    </main>
  `;
}

function bindLogin() {
  const form = root.querySelector("[data-auth-form]");
  const messageNode = root.querySelector("[data-auth-message]");
  form.addEventListener("submit", async (event) => {
    event.preventDefault();
    const button = form.querySelector("button[type=submit]");
    if (button.disabled) return;
    const values = new FormData(form);
    const mode = form.dataset.mode;
    button.disabled = true;
    button.textContent = "Подождите…";
    messageNode.hidden = true;

    try {
      if (mode === "recovery") {
        await supabaseAuth.requestPasswordReset(values.get("email"));
        messageNode.textContent = "Если аккаунт с таким адресом существует, письмо для восстановления будет отправлено. Смену пароля завершите на raymondovich.ru.";
        messageNode.dataset.kind = "success";
        messageNode.hidden = false;
        form.reset();
        return;
      }

      await supabaseAuth.signIn(values.get("identifier"), values.get("password"));
      const user = await supabaseAuth.getUser();
      if (!user?.id) throw new Error("Не удалось подтвердить сессию. Повторите вход.");
      const isAdmin = await supabaseAuth.checkAdminAccess();
      navigate(isAdmin ? "projects" : "access-denied", true);
    } catch (error) {
      if (error?.status === 403) {
        navigate("access-denied", true);
        return;
      }
      messageNode.textContent = error?.status === 429
        ? "Слишком много попыток. Подождите и повторите."
        : /invalid login credentials|invalid credentials/i.test(error?.message || "")
          ? "Неверный логин или пароль."
          : error?.message || "Не удалось выполнить операцию. Попробуйте позже.";
      messageNode.dataset.kind = "error";
      messageNode.hidden = false;
    } finally {
      button.disabled = false;
      button.textContent = mode === "recovery" ? "Отправить ссылку" : "Войти";
    }
  });
}

async function renderRoute() {
  const currentVersion = ++routeVersion;
  const route = routeName();

  if (route === "home") {
    document.title = "Raymondovich.online";
    root.innerHTML = homeMarkup();
    return;
  }

  if (route === "login" || route === "login/forgot-password") {
    document.title = route.includes("forgot") ? "Восстановление доступа — Raymondovich" : "Вход — Raymondovich";
    root.innerHTML = loginMarkup(route.includes("forgot"));
    bindLogin();
    try {
      const user = await supabaseAuth.getUser();
      if (currentVersion !== routeVersion || !user?.id) return;
      const isAdmin = await supabaseAuth.checkAdminAccess();
      if (currentVersion === routeVersion) navigate(isAdmin ? "projects" : "access-denied", true);
    } catch {
      // Keep the login form available if an existing session cannot be checked.
    }
    return;
  }

  const protectedRoutes = new Set([
    "projects",
    "ai-system-trader",
    "ai-traders",
    "market-data-downloader",
    "mark-price-downloader",
    "historical-data-bundle",
    "access-denied",
  ]);

  if (protectedRoutes.has(route)) {
    root.innerHTML = '<div class="app-loading" role="status">Проверяем доступ…</div>';
    try {
      const user = await supabaseAuth.getUser();
      if (currentVersion !== routeVersion) return;
      if (!user?.id) {
        navigate("login", true);
        return;
      }
      const isAdmin = await supabaseAuth.checkAdminAccess();
      if (currentVersion !== routeVersion) return;
      if (route !== "access-denied" && !isAdmin) {
        navigate("access-denied", true);
        return;
      }
      if (route === "access-denied" && isAdmin) {
        navigate("projects", true);
        return;
      }
      if (route === "ai-traders") {
        navigate("ai-system-trader", true);
        return;
      }

      const onSignOut = async () => {
        await supabaseAuth.signOut();
        navigate("home", true);
      };

      if (route === "projects") {
        document.title = "Мои проекты — Raymondovich";
        renderProjects(root, user, onSignOut);
      } else if (route === "ai-system-trader") {
        document.title = "AI System Trader — Raymondovich Trading";
        renderAiTraders(root, user, onSignOut);
      } else if (route === "market-data-downloader") {
        document.title = "Bybit Market Data Downloader — Raymondovich Trading";
        renderMarketDataDownloader(root, user, onSignOut);
      } else if (route === "mark-price-downloader") {
        document.title = "Bybit Mark Price Downloader — Raymondovich Trading";
        renderMarkPriceDownloader(root, user, onSignOut);
      } else if (route === "historical-data-bundle") {
        document.title = "Historical Data Bundle — Raymondovich Trading";
        renderHistoricalDataBundle(root, user, onSignOut);
      } else {
        document.title = "Доступ ограничен — Raymondovich";
        root.innerHTML = deniedMarkup(user);
        root.querySelector("[data-account-message]").textContent = user.email || "Вы вошли в аккаунт Raymondovich.";
        root.querySelector("[data-sign-out]").addEventListener("click", async (event) => {
          const button = event.currentTarget;
          button.disabled = true;
          button.textContent = "Выходим…";
          try {
            await onSignOut();
          } finally {
            navigate("home", true);
          }
        });
      }
    } catch {
      if (currentVersion !== routeVersion) return;
      root.innerHTML = '<section class="ai-traders-error"><h1>Не удалось проверить доступ</h1><p>Рабочая область не открыта. Проверьте подключение и повторите попытку.</p><button type="button" data-retry>Повторить</button><a href="/#login">Вернуться ко входу</a></section>';
      root.querySelector("[data-retry]").addEventListener("click", () => void renderRoute());
    }
    return;
  }

  navigate("home", true);
}

window.addEventListener("hashchange", () => void renderRoute());
void renderRoute();
