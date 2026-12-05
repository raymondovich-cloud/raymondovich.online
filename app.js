// version 1.0
const app = document.querySelector("#app");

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
    description: "Используйте имя пользователя или адрес электронной почты и пароль.",
    fields: `
      <div class="form-field"><label for="identity">Логин или email</label><input id="identity" name="identity" autocomplete="username" required maxlength="254" placeholder="Логин или email"></div>
      <div class="form-field"><label for="password">Пароль</label><div class="password-wrap"><input id="password" name="password" type="password" autocomplete="current-password" required><button class="password-toggle" type="button" data-toggle-password="password">Показать</button></div></div>`,
    submit: "Войти",
    links: '<a href="#reset-password">Забыли пароль?</a><a href="#register">Создать аккаунт</a>'
  }),
  register: () => authCard({
    title: "Создание аккаунта",
    description: "Заполните данные. Отправка регистрации станет доступна после подключения авторизации.",
    fields: `
      <div class="form-field"><label for="full-name">Имя и фамилия</label><input id="full-name" name="full_name" autocomplete="name" required maxlength="120"></div>
      <div class="form-field"><label for="birth-date">Дата рождения</label><input id="birth-date" name="birth_date" type="date" autocomplete="bday" required></div>
      <div class="form-field"><label for="username">Имя пользователя</label><input id="username" name="username" autocomplete="username" required minlength="3" maxlength="32" pattern="[A-Za-z0-9_]+" aria-describedby="username-help"><small id="username-help" class="form-message">Латинские буквы, цифры и знак подчёркивания.</small></div>
      <div class="form-field"><label for="email">Email</label><input id="email" name="email" type="email" autocomplete="email" required maxlength="254"></div>
      <div class="form-field"><label for="new-password">Пароль</label><div class="password-wrap"><input id="new-password" name="password" type="password" autocomplete="new-password" required minlength="8"><button class="password-toggle" type="button" data-toggle-password="new-password">Показать</button></div></div>`,
    submit: "Продолжить",
    links: '<a href="#login">Уже есть аккаунт? Войти</a>'
  }),
  "reset-password": () => authCard({
    title: "Восстановление пароля",
    description: "Укажите email, привязанный к аккаунту. Отправка письма станет доступна после подключения Supabase Auth.",
    fields: '<div class="form-field"><label for="reset-email">Email</label><input id="reset-email" name="email" type="email" autocomplete="email" required maxlength="254" placeholder="name@example.com"></div>',
    submit: "Отправить инструкцию",
    links: '<a href="#login">Вернуться ко входу</a>'
  })
};

function authCard({ title, description, fields, submit, links }) {
  return `<section class="auth-card" aria-labelledby="page-title">
    <p class="eyebrow">RAYMONDOVICH ACCOUNT</p>
    <h1 id="page-title">${title}</h1>
    <p class="auth-description">${description}</p>
    <form novalidate>
      ${fields}
      <button class="button form-submit" type="submit">${submit}</button>
      <p class="form-message" role="status" aria-live="polite"></p>
    </form>
    <nav class="auth-links" aria-label="Ссылки аккаунта">${links}</nav>
  </section>`;
}

function render() {
  const route = location.hash.replace(/^#\/?/, "") || "home";
  const view = views[route] || views.home;
  app.innerHTML = view();
  app.focus({ preventScroll: true });
}

document.addEventListener("click", event => {
  const toggle = event.target.closest("[data-toggle-password]");
  if (!toggle) return;
  const input = document.getElementById(toggle.dataset.togglePassword);
  if (!input) return;
  const visible = input.type === "password";
  input.type = visible ? "text" : "password";
  toggle.textContent = visible ? "Скрыть" : "Показать";
});

document.addEventListener("submit", event => {
  const form = event.target.closest(".auth-card form");
  if (!form) return;
  event.preventDefault();
  const message = form.querySelector(".form-message[role='status']");
  if (!form.reportValidity()) {
    message.textContent = "Проверьте заполнение обязательных полей.";
    message.dataset.state = "error";
    return;
  }
  message.textContent = "Форма подготовлена. Авторизация ещё не подключена: на этом этапе данные не отправляются и не сохраняются.";
  message.dataset.state = "info";
});

window.addEventListener("hashchange", render);
render();
