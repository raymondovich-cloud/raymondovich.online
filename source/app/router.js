/* Version: 1.3.0 */
/* Updated: 2026-12-05 */

/**
 * Hash-based SPA router for raymondovich.online.
 * Public routes: #home, #login, #login/forgot-password.
 * Protected routes: #ai-traders, #market-data-downloader, #access-denied.
 */

import { supabaseAuth } from "../infrastructure/auth/supabase-auth.js?v=1.1.1";
import { renderAiTraders } from "../modules/ai-traders/ai-traders.js?v=1.0.4";
import { renderMarketDataDownloader } from "../modules/market-data-downloader/index.js?v=1.0.4";
import { renderMarkPriceDownloader } from "../modules/mark-price-downloader/index.js?v=1.0.0";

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
  const identity = user?.email || "Вы вошли в аккаунт Raymondovich.";
  return `
    <main class="auth-page">
      <section class="auth-panel" aria-labelledby="denied-title">
        <a class="auth-brand" href="/#home">RAYMONDOVICH</a>
        <h1 class="auth-heading" id="denied-title">Доступ ограничен</h1>
        <p class="auth-description">Вы вошли в аккаунт Raymondovich, но раздел AI Traders доступен только администратору экосистемы.</p>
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
      navigate(isAdmin ? "ai-traders" : "access-denied", true);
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
      if (currentVersion === routeVersion) navigate(isAdmin ? "ai-traders" : "access-denied", true);
    } catch {
      // Keep the login form available if an existing session cannot be checked.
    }
    return;
  }

  if (route === "ai-traders" || route === "market-data-downloader" || route === "mark-price-downloader" || route === "access-denied") {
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
      if ((route === "ai-traders" || route === "market-data-downloader" || route === "mark-price-downloader") && !isAdmin) {
        navigate("access-denied", true);
        return;
      }
      if (route === "access-denied" && isAdmin) {
        navigate("ai-traders", true);
        return;
      }
      if (route === "ai-traders") {
        document.title = "AI Traders — Raymondovich";
        renderAiTraders(root, user, async () => {
          await supabaseAuth.signOut();
          navigate("home", true);
        });
      } else if (route === "market-data-downloader") {
        document.title = "Bybit Market Data Downloader — Raymondovich";
        renderMarketDataDownloader(root, user, async () => {
          await supabaseAuth.signOut();
          navigate("home", true);
        });
      } else if (route === "mark-price-downloader") {
        document.title = "Bybit Mark Price Downloader — Raymondovich";
        renderMarkPriceDownloader(root, user, async () => {
          await supabaseAuth.signOut();
          navigate("home", true);
        });
      } else {
        document.title = "Доступ ограничен — Raymondovich";
        root.innerHTML = deniedMarkup(user);
        root.querySelector("[data-account-message]").textContent = user.email || "Вы вошли в аккаунт Raymondovich.";
        root.querySelector("[data-sign-out]").addEventListener("click", async (event) => {
          const button = event.currentTarget;
          button.disabled = true;
          button.textContent = "Выходим…";
          try {
            await supabaseAuth.signOut();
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
