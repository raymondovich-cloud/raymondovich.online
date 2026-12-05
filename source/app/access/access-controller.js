/* Version: 1.0.0 */
/* Updated: 2026-12-05 */

import { supabaseAuth } from "../../infrastructure/auth/supabase-auth.js";
import { renderAiTraders } from "../../modules/ai-traders/ai-traders.js";

const publicView = document.querySelector("#public-view");
const authRoot = document.querySelector("#auth-root");
const applicationRoot = document.querySelector("#application-root");

let routeSequence = 0;
let busy = false;

function showOnly(target) {
  publicView.hidden = target !== publicView;
  authRoot.hidden = target !== authRoot;
  applicationRoot.hidden = target !== applicationRoot;
}

function routeName() {
  return window.location.hash.replace(/^#/, "").split("?")[0].toLowerCase();
}

function setMessage(node, message, kind = "info") {
  node.textContent = message;
  node.dataset.kind = kind;
  node.hidden = !message;
}

function renderAuthForm(mode, message = "", kind = "info") {
  showOnly(authRoot);

  const isRecovery = mode === "forgot-password";
  authRoot.innerHTML = `
    <section class="auth-panel" aria-labelledby="auth-title">
      <a class="auth-brand" href="/">RAYMONDOVICH</a>
      <h1 class="auth-heading" id="auth-title">${isRecovery ? "Восстановление доступа" : "Вход в аккаунт"}</h1>
      <p class="auth-description">
        ${isRecovery
          ? "Укажите электронную почту аккаунта. Ссылка для смены пароля будет отправлена на неё."
          : "Используйте тот же логин или электронную почту и пароль, что и на raymondovich.ru."}
      </p>
      <p class="auth-message" data-auth-message role="status" aria-live="polite" hidden></p>
      <form class="auth-form" data-auth-form novalidate>
        ${isRecovery
          ? '<label class="auth-field"><span>Электронная почта</span><input name="email" type="email" autocomplete="email" maxlength="254" required></label>'
          : '<label class="auth-field"><span>Логин или электронная почта</span><input name="identifier" type="text" autocomplete="username" maxlength="254" required></label><label class="auth-field"><span>Пароль</span><input name="password" type="password" autocomplete="current-password" maxlength="256" required></label>'}
        <button class="auth-submit" type="submit">${isRecovery ? "Отправить ссылку" : "Войти"}</button>
      </form>
      <nav class="auth-links" aria-label="Действия аккаунта">
        ${isRecovery
          ? '<a href="#login">Вернуться ко входу</a>'
          : '<a href="#forgot-password">Не помню пароль</a><a href="https://raymondovich.ru/" rel="noopener">Создать аккаунт на raymondovich.ru</a>'}
      </nav>
      <a class="auth-home-link" href="/">На главную</a>
    </section>
  `;

  const messageNode = authRoot.querySelector("[data-auth-message]");
  setMessage(messageNode, message, kind);
  authRoot.querySelector("[data-auth-form]").addEventListener("submit", (event) => {
    event.preventDefault();
    void submitAuthForm(mode, event.currentTarget);
  });
}

async function submitAuthForm(mode, form) {
  if (busy) return;
  busy = true;

  const button = form.querySelector("button[type=submit]");
  const messageNode = authRoot.querySelector("[data-auth-message]");
  const values = new FormData(form);
  button.disabled = true;
  button.textContent = "Подождите…";
  setMessage(messageNode, "");

  try {
    if (mode === "forgot-password") {
      await supabaseAuth.requestPasswordReset(values.get("email"));
      setMessage(
        messageNode,
        "Если аккаунт с таким адресом существует, письмо для восстановления будет отправлено. Смену пароля завершите на raymondovich.ru.",
        "success"
      );
      form.reset();
    } else {
      await supabaseAuth.signIn(values.get("identifier"), values.get("password"));
      const user = await supabaseAuth.getUser();
      if (!user?.id) throw new Error("Не удалось подтвердить сессию. Попробуйте войти ещё раз.");
      window.location.hash = "ai-traders";
    }
  } catch (error) {
    const message = error?.status === 429
      ? "Слишком много попыток. Подождите и повторите."
      : /invalid login credentials|invalid credentials/i.test(error?.message || "")
        ? "Неверный логин или пароль."
        : error?.message || "Не удалось выполнить операцию. Попробуйте позже.";
    setMessage(messageNode, message, "error");
  } finally {
    busy = false;
    if (button.isConnected) {
      button.disabled = false;
      button.textContent = mode === "forgot-password" ? "Отправить ссылку" : "Войти";
    }
  }
}

async function openApplication(sequence) {
  showOnly(applicationRoot);
  applicationRoot.innerHTML = '<div class="app-loading" role="status">Проверяем сессию…</div>';

  try {
    const user = await supabaseAuth.getUser();
    if (sequence !== routeSequence) return;
    if (!user?.id) {
      window.location.hash = "login";
      return;
    }

    renderAiTraders(applicationRoot, user, async () => {
      try {
        await supabaseAuth.signOut();
      } finally {
        window.location.hash = "login";
      }
    });
  } catch {
    if (sequence !== routeSequence) return;
    renderAuthForm("login", "Не удалось проверить сессию. Проверьте подключение и войдите повторно.", "error");
  }
}

async function handleRoute() {
  const sequence = ++routeSequence;
  const route = routeName();

  if (!route) {
    try {
      const user = await supabaseAuth.getUser();
      if (sequence !== routeSequence) return;
      if (user?.id) {
        window.location.hash = "ai-traders";
        return;
      }
    } catch {
      // The public placeholder remains available if Auth cannot be reached.
    }
    showOnly(publicView);
    return;
  }

  if (route === "login" || route === "forgot-password") {
    try {
      const user = await supabaseAuth.getUser();
      if (sequence !== routeSequence) return;
      if (user?.id) {
        window.location.hash = "ai-traders";
        return;
      }
    } catch {
      // A failed session lookup must not prevent the user from attempting sign-in.
    }
    renderAuthForm(route);
    return;
  }

  if (route === "ai-traders") {
    await openApplication(sequence);
    return;
  }

  window.location.hash = "login";
}

function consumeAuthRedirect() {
  const params = new URLSearchParams(window.location.hash.replace(/^#/, ""));
  const accessToken = params.get("access_token");
  const refreshToken = params.get("refresh_token");
  if (!accessToken || !refreshToken) return;

  supabaseAuth.acceptRedirectSession({
    access_token: accessToken,
    refresh_token: refreshToken,
    expires_in: Number(params.get("expires_in") || 3600),
  });
  window.history.replaceState(null, "", window.location.pathname + window.location.search);
  window.location.hash = params.get("type") === "recovery" ? "login" : "ai-traders";
}

window.addEventListener("hashchange", () => void handleRoute());
window.addEventListener("storage", (event) => {
  if (event.key === "raymondovich-online-auth-session" && !event.newValue && routeName() === "ai-traders") {
    window.location.hash = "login";
  }
});

consumeAuthRedirect();
void handleRoute();
