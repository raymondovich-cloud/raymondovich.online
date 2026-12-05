/* Version: 1.0.1 */
/* Updated: 2026-12-05 */

import { supabaseAuth } from "../../infrastructure/auth/supabase-auth.js?v=1.1.0";

const message = document.querySelector("[data-account-message]");
const signOut = document.querySelector("[data-sign-out]");

void (async () => {
  try {
    const user = await supabaseAuth.getUser();
    if (!user?.id) {
      window.location.replace("/login.html");
      return;
    }
    message.textContent = user.email || "Вы вошли в аккаунт Raymondovich.";
  } catch {
    message.textContent = "Не удалось проверить текущую сессию.";
  }
})();

signOut.addEventListener("click", async () => {
  signOut.disabled = true;
  signOut.textContent = "Выходим…";
  try {
    await supabaseAuth.signOut();
  } finally {
    window.location.replace("/");
  }
});
