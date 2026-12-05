/* Version: 1.0.1 */
/* Updated: 2026-12-05 */

import { supabaseAuth } from "../../infrastructure/auth/supabase-auth.js?v=1.1.0";

const root = document.querySelector("#auth-root");
let busy = false;

function setMessage(message, kind = "info") {
  const node = root.querySelector("[data-auth-message]");
  node.textContent = message;
  node.dataset.kind = kind;
  node.hidden = !message;
}

function renderRecovery() {
  root.querySelector(".auth-heading").textContent = "Восстановление доступа";
  root.querySelector(".auth-description").textContent =
    "Укажите электронную почту аккаунта. Ссылка для восстановления будет отправлена на неё.";
  root.querySelector("[data-auth-form]").innerHTML = `
    <label class="auth-field"><span>Электронная почта</span><input name="email" type="email" autocomplete="email" maxlength="254" required></label>
    <button class="auth-submit" type="submit">Отправить ссылку</button>
  `;
  root.querySelector(".auth-links").innerHTML = '<a href="/login.html">Вернуться ко входу</a>';
  root.querySelector("[data-auth-form]").dataset.mode = "recovery";
}

function renderLogin() {
  root.querySelector(".auth-heading").textContent = "Вход в аккаунт";
  root.querySelector(".auth-description").textContent =
    "Используйте тот же логин или электронную почту и пароль, что и на raymondovich.ru.";
  root.querySelector("[data-auth-form]").innerHTML = `
    <label class="auth-field"><span>Логин или электронная почта</span><input name="identifier" type="text" autocomplete="username" maxlength="254" required></label>
    <label class="auth-field"><span>Пароль</span><input name="password" type="password" autocomplete="current-password" maxlength="256" required></label>
    <button class="auth-submit" type="submit">Войти</button>
  `;
  root.querySelector(".auth-links").innerHTML =
    '<a href="#forgot-password">Не помню пароль</a><a href="https://raymondovich.ru/" rel="noopener">Создать аккаунт</a>';
  root.querySelector("[data-auth-form]").dataset.mode = "login";
}

root.querySelector("[data-auth-form]").addEventListener("submit", async (event) => {
  event.preventDefault();
  if (busy) return;

  const form = event.currentTarget;
  const mode = form.dataset.mode || "login";
  const values = new FormData(form);
  const button = form.querySelector("button[type=submit]");
  busy = true;
  button.disabled = true;
  button.textContent = "Подождите…";
  setMessage("");

  try {
    if (mode === "recovery") {
      await supabaseAuth.requestPasswordReset(values.get("email"));
      setMessage(
        "Если аккаунт с таким адресом существует, письмо для восстановления будет отправлено. Смену пароля завершите на raymondovich.ru.",
        "success"
      );
      form.reset();
    } else {
      await supabaseAuth.signIn(values.get("identifier"), values.get("password"));
      const user = await supabaseAuth.getUser();
      if (!user?.id) throw new Error("Не удалось подтвердить сессию. Повторите вход.");
      const isAdmin = await supabaseAuth.checkAdminAccess();
      window.location.replace(isAdmin ? "/ai-traders.html" : "/access-denied.html");
    }
  } catch (error) {
    if (error?.status === 403) {
      window.location.replace("/access-denied.html");
      return;
    }
    const message = error?.status === 429
      ? "Слишком много попыток. Подождите и повторите."
      : /invalid login credentials|invalid credentials/i.test(error?.message || "")
        ? "Неверный логин или пароль."
        : error?.message || "Не удалось выполнить операцию. Попробуйте позже.";
    setMessage(message, "error");
  } finally {
    busy = false;
    if (button.isConnected) {
      button.disabled = false;
      button.textContent = mode === "recovery" ? "Отправить ссылку" : "Войти";
    }
  }
});

window.addEventListener("hashchange", () => {
  if (window.location.hash === "#forgot-password") renderRecovery();
  else renderLogin();
});

if (window.location.hash === "#forgot-password") renderRecovery();

void (async () => {
  try {
    const user = await supabaseAuth.getUser();
    if (!user?.id) return;
    const isAdmin = await supabaseAuth.checkAdminAccess();
    window.location.replace(isAdmin ? "/ai-traders.html" : "/access-denied.html");
  } catch {
    // Stay on the login page if the session cannot be checked.
  }
})();
