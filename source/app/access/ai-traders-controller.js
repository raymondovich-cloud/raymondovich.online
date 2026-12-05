/* Version: 1.0.1 */
/* Updated: 2026-12-05 */

import { supabaseAuth } from "../../infrastructure/auth/supabase-auth.js?v=1.1.0";
import { renderAiTraders } from "../../modules/ai-traders/ai-traders.js";

const root = document.querySelector("#application-root");

async function initialize() {
  try {
    const user = await supabaseAuth.getUser();
    if (!user?.id) {
      window.location.replace("/login.html");
      return;
    }

    const isAdmin = await supabaseAuth.checkAdminAccess();
    if (!isAdmin) {
      window.location.replace("/access-denied.html");
      return;
    }

    renderAiTraders(root, user, async () => {
      await supabaseAuth.signOut();
      window.location.replace("/");
    });
  } catch (error) {
    root.innerHTML = "";
    const panel = document.createElement("section");
    panel.className = "ai-traders-error";
    const title = document.createElement("h1");
    title.textContent = "Не удалось проверить доступ";
    const description = document.createElement("p");
    description.textContent =
      "Рабочая область не открыта. Проверьте подключение и повторите попытку.";
    const retry = document.createElement("button");
    retry.type = "button";
    retry.textContent = "Повторить";
    retry.addEventListener("click", () => window.location.reload());
    const logout = document.createElement("a");
    logout.href = "/login.html";
    logout.textContent = "Вернуться ко входу";
    panel.append(title, description, retry, logout);
    root.append(panel);
  }
}

void initialize();
