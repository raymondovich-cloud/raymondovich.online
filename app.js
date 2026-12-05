// version 2.0
import { supabase, supabaseUrl, publishableKey } from "./supabase-client.js";

const app = document.querySelector("#app");
const edgeBase = `${supabaseUrl}/functions/v1`;
let authSubscription;

const views = {
  home: () => `
    <section class="home-view" aria-labelledby="page-title">
      <p class="eyebrow">Digital project ecosystem</p>
      <h1 id="page-title">Сайт в разработке</h1>
      <p class="lead">Мы готовим RAYMONDOVICH.ONLINE к запуску. Здесь будет доступна работа с цифровыми продуктами и проектами экосистемы.</p>
      <div class="home-actions">
        <a class="button" href="#register">Создать аккаунт</a>
        <a class="button button-secondary" href="#login">Войти</a>
      </div>
    </section>`,
  login: () => authCard({
    title: "Вход в аккаунт",
    description: "Войдите с помощью логина или адреса электронной почты и пароля.",
    fields: `
      <div class="form-field"><label for="identity">Логин или email</label><input id="identity" name="identity" autocomplete="username" required maxlength="254" placeholder="Логин или email"></div>
      <div class="form-field"><label for="password">Пароль</label><div class="password-wrap"><input id="password" name="password" type="password" autocomplete="current-password" required><button class="password-toggle" type="button" data-toggle-password="password">Показать</button></div></div>`,
    submit: "Войти",
    links: '<a href="#reset-password">Забыли пароль?</a><a href="#register">Создать аккаунт</a>',
    form: "login"
  }),
  register: () => authCard({
    title: "Создание аккаунта",
    description: "Будет создан аккаунт в действующей системе RAYMONDOVICH.",
    fields: `
      <div class="form-field"><label for="full-name">Имя и фамилия</label><input id="full-name" name="full_name" autocomplete="name" required minlength="3" maxlength="160"></div>
      <div class="form-field"><label for="birth-date">Дата рождения</label><input id="birth-date" name="birth_date" type="date" autocomplete="bday" required></div>
      <div class="form-field"><label for="username">Имя пользователя</label><input id="username" name="username" autocomplete="username" required minlength="3" maxlength="24" pattern="[a-z0-9][a-z0-9._-]{2,23}" aria-describedby="username-help"><small id="username-help" class="form-message">3–24 символа: строчные латинские буквы, цифры, точка, дефис или подчёркивание. Первый символ — буква или цифра.</small></div>
      <div class="form-field"><label for="email">Email</label><input id="email" name="email" type="email" autocomplete="email" required maxlength="254"></div>
      <div class="form-field"><label for="new-password">Пароль</label><div class="password-wrap"><input id="new-password" name="password" type="password" autocomplete="new-password" required minlength="8"><button class="password-toggle" type="button" data-toggle-password="new-password">Показать</button></div></div>`,
    submit: "Создать аккаунт",
    links: '<a href="#login">Уже есть аккаунт? Войти</a>',
    form: "register"
  }),
  "reset-password": () => authCard({
    title: "Восстановление пароля",
    description: "Укажите email, привязанный к вашему аккаунту. Мы отправим письмо, если для адреса доступно восстановление.",
    fields: '<div class="form-field"><label for="reset-email">Email</label><input id="reset-email" name="email" type="email" autocomplete="email" required maxlength="254" placeholder="name@example.com"></div>',
    submit: "Отправить инструкцию",
    links: '<a href="#login">Вернуться ко входу</a>',
    form: "reset"
  }),
  "update-password": () => authCard({
    title: "Новый пароль",
    description: "Задайте новый пароль для своего аккаунта.",
    fields: `
      <div class="form-field"><label for="new-password">Новый пароль</label><div class="password-wrap"><input id="new-password" name="password" type="password" autocomplete="new-password" required minlength="8"><button class="password-toggle" type="button" data-toggle-password="new-password">Показать</button></div></div>
      <div class="form-field"><label for="confirm-password">Повторите пароль</label><input id="confirm-password" name="confirm_password" type="password" autocomplete="new-password" required minlength="8"></div>`,
    submit: "Сохранить пароль",
    links: '<a href="#login">Вернуться ко входу</a>',
    form: "update-password"
  })
};

function authCard({ title, description, fields, submit, links, form }) {
  return `<section class="auth-card" aria-labelledby="page-title">
    <p class="eyebrow">RAYMONDOVICH ACCOUNT</p>
    <h1 id="page-title">${title}</h1>
    <p class="auth-description">${description}</p>
    <form data-form="${form}">
      ${fields}
      <button class="button form-submit" type="submit">${submit}</button>
      <p class="form-message" role="status" aria-live="polite"></p>
    </form>
    <nav class="auth-links" aria-label="Ссылки аккаунта">${links}</nav>
  </section>`;
}

function accountView(user) {
  const email = escapeHtml(user.email || "Email не указан");
  return `<section class="auth-card" aria-labelledby="page-title">
    <p class="eyebrow">RAYMONDOVICH ACCOUNT</p>
    <h1 id="page-title">Вы вошли</h1>
    <p class="auth-description">Сессия действующей учётной записи активна.</p>
    <p class="account-email">${email}</p>
    <button class="button form-submit" type="button" data-sign-out>Выйти из аккаунта</button>
    <p class="form-message" role="status" aria-live="polite"></p>
  </section>`;
}

function escapeHtml(value) {
  return String(value).replace(/[&<>"']/g, char => ({
    "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;"
  })[char]);
}

function setMessage(form, text, state = "info") {
  const message = form?.querySelector(".form-message[role='status']");
  if (!message) return;
  message.textContent = text;
  message.dataset.state = state;
}

function setBusy(form, busy, label) {
  const button = form.querySelector('button[type="submit"]');
  if (!button) return;
  if (busy) {
    button.dataset.originalLabel = button.textContent;
    button.disabled = true;
    button.textContent = label || "Подождите…";
  } else {
    button.disabled = false;
    button.textContent = button.dataset.originalLabel || button.textContent;
  }
}

async function currentUser() {
  const { data: { user }, error } = await supabase.auth.getUser();
  return error ? null : user;
}

async function render() {
  const route = location.hash.replace(/^#\/?/, "") || "home";
  if (route === "account") {
    const user = await currentUser();
    if (!user) {
      location.hash = "#login";
      return;
    }
    app.innerHTML = accountView(user);
    return;
  }
  app.innerHTML = (views[route] || views.home)();
}

async function signIn(form) {
  const identity = form.elements.identity.value.trim();
  const password = form.elements.password.value;
  setBusy(form, true, "Входим…");
  try {
    let session;
    if (identity.includes("@")) {
      const { data, error } = await supabase.auth.signInWithPassword({ email: identity, password });
      if (error) throw error;
      session = data.session;
    } else {
      const response = await fetch(`${edgeBase}/username-sign-in`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          apikey: publishableKey
        },
        body: JSON.stringify({ username: identity.toLowerCase(), password })
      });
      const result = await response.json().catch(() => ({}));
      if (!response.ok || !result.session) throw new Error(result.error || "Не удалось выполнить вход.");
      session = result.session;
      const { error } = await supabase.auth.setSession({
        access_token: session.access_token,
        refresh_token: session.refresh_token
      });
      if (error) throw error;
    }
    location.hash = "#account";
  } catch (error) {
    setMessage(form, error.message || "Неверный логин или пароль.", "error");
  } finally {
    setBusy(form, false);
  }
}

async function register(form) {
  const fullName = form.elements.full_name.value.trim().replace(/\s+/g, " ");
  const birthDate = form.elements.birth_date.value;
  const username = form.elements.username.value.trim().toLowerCase();
  const email = form.elements.email.value.trim().toLowerCase();
  const password = form.elements.password.value;
  const date = new Date(`${birthDate}T00:00:00`);
  if (!birthDate || !Number.isFinite(date.getTime()) || date > new Date()) {
    setMessage(form, "Укажите корректную дату рождения.", "error");
    return;
  }
  if (!/^[a-z0-9][a-z0-9._-]{2,23}$/.test(username)) {
    setMessage(form, "Имя пользователя не соответствует требованиям.", "error");
    return;
  }
  setBusy(form, true, "Создаём аккаунт…");
  try {
    const { data, error } = await supabase.auth.signUp({
      email,
      password,
      options: {
        emailRedirectTo: window.location.origin,
        data: { full_name: fullName, birth_date: birthDate, username }
      }
    });
    if (error) throw error;
    if (data.session) {
      location.hash = "#account";
    } else {
      setMessage(form, "Запрос регистрации принят. Проверьте почту и подтвердите адрес, если пришло письмо подтверждения.", "success");
      form.reset();
    }
  } catch (error) {
    const raw = String(error.message || "");
    const friendly = /username|duplicate|unique|user_profiles/i.test(raw)
      ? "Не удалось создать аккаунт. Проверьте, не занят ли этот логин или email, и повторите попытку."
      : raw || "Не удалось зарегистрироваться. Попробуйте позже.";
    setMessage(form, friendly, "error");
  } finally {
    setBusy(form, false);
  }
}

async function requestPasswordReset(form) {
  const email = form.elements.email.value.trim().toLowerCase();
  setBusy(form, true, "Отправляем…");
  try {
    const { error } = await supabase.auth.resetPasswordForEmail(email, {
      redirectTo: window.location.origin
    });
    if (error) throw error;
    setMessage(form, "Если аккаунт с таким адресом существует, на почту придёт письмо со ссылкой для смены пароля.", "success");
    form.reset();
  } catch (error) {
    setMessage(form, error.message || "Не удалось отправить запрос. Попробуйте позже.", "error");
  } finally {
    setBusy(form, false);
  }
}

async function updatePassword(form) {
  const password = form.elements.password.value;
  const confirmation = form.elements.confirm_password.value;
  if (password !== confirmation) {
    setMessage(form, "Пароли не совпадают.", "error");
    return;
  }
  setBusy(form, true, "Сохраняем…");
  try {
    const { error } = await supabase.auth.updateUser({ password });
    if (error) throw error;
    await supabase.auth.signOut();
    location.hash = "#login";
  } catch (error) {
    setMessage(form, error.message || "Не удалось изменить пароль.", "error");
  } finally {
    setBusy(form, false);
  }
}

document.addEventListener("click", async event => {
  const toggle = event.target.closest("[data-toggle-password]");
  if (toggle) {
    const input = document.getElementById(toggle.dataset.togglePassword);
    if (!input) return;
    const visible = input.type === "password";
    input.type = visible ? "text" : "password";
    toggle.textContent = visible ? "Скрыть" : "Показать";
    return;
  }
  if (event.target.closest("[data-sign-out]")) {
    await supabase.auth.signOut();
    location.hash = "#home";
  }
});

document.addEventListener("submit", async event => {
  const form = event.target.closest(".auth-card form");
  if (!form) return;
  event.preventDefault();
  if (!form.reportValidity()) {
    setMessage(form, "Проверьте заполнение обязательных полей.", "error");
    return;
  }
  const action = {
    login: signIn,
    register,
    reset: requestPasswordReset,
    "update-password": updatePassword
  }[form.dataset.form];
  if (action) await action(form);
});

document.addEventListener("input", event => {\n  if (event.target?.name === "username") event.target.value = event.target.value.toLowerCase();\n});\n\nwindow.addEventListener("hashchange", render);
const { data: authListener } = supabase.auth.onAuthStateChange((event, session) => {
  if (event === "PASSWORD_RECOVERY") {
    if (location.hash !== "#update-password") location.hash = "#update-password";
    else render();
    return;
  }
  if (event === "SIGNED_IN" && session && !["#update-password"].includes(location.hash)) {
    location.hash = "#account";
  }
  if (event === "SIGNED_OUT" && location.hash === "#account") location.hash = "#login";
});
authSubscription = authListener.subscription;
render();
