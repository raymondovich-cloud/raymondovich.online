/* Version: 1.1.0 */
/* Updated: 2026-12-05 */

/**
 * Browser adapter for the existing Raymondovich Supabase Auth project.
 * Authentication and identity are shared with raymondovich.ru.
 */

const SUPABASE_URL = "https://yajybgdorhxebbigwjgi.supabase.co";
const SUPABASE_PUBLISHABLE_KEY = "sb_publishable_2d3FG3DEk49zKUdJDm3VrA_SAwLL1pp";
const SESSION_STORAGE_KEY = "raymondovich-online-auth-session";
const USERNAME_SIGN_IN_URL = `${SUPABASE_URL}/functions/v1/username-sign-in`;
const ADMIN_ACCESS_URL = `${SUPABASE_URL}/functions/v1/admin-access`;

function readStoredSession() {
  try {
    const raw = window.localStorage.getItem(SESSION_STORAGE_KEY);
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}

function persistSession(session) {
  if (!session?.access_token || !session?.refresh_token) {
    window.localStorage.removeItem(SESSION_STORAGE_KEY);
    return null;
  }

  const normalized = {
    access_token: session.access_token,
    refresh_token: session.refresh_token,
    expires_at: Number(session.expires_at) ||
      Math.floor(Date.now() / 1000) + Number(session.expires_in || 3600),
  };

  window.localStorage.setItem(SESSION_STORAGE_KEY, JSON.stringify(normalized));
  return normalized;
}

async function parseResponse(response) {
  const payload = await response.json().catch(() => ({}));
  if (!response.ok) {
    const error = new Error(
      payload.msg ||
      payload.message ||
      payload.error_description ||
      payload.error ||
      "Не удалось выполнить запрос к сервису авторизации."
    );
    error.status = response.status;
    error.code = payload.code || payload.error_code || null;
    throw error;
  }
  return payload;
}

async function authRequest(path, { method = "GET", body, accessToken, redirectTo } = {}) {
  const url = new URL(`${SUPABASE_URL}${path}`);
  if (redirectTo) url.searchParams.set("redirect_to", redirectTo);

  const headers = {
    apikey: SUPABASE_PUBLISHABLE_KEY,
    "Content-Type": "application/json",
  };
  if (accessToken) headers.Authorization = `Bearer ${accessToken}`;

  const response = await fetch(url, {
    method,
    headers,
    body: body === undefined ? undefined : JSON.stringify(body),
    cache: "no-store",
  });
  return parseResponse(response);
}

async function refreshSession(session) {
  const payload = await authRequest("/auth/v1/token?grant_type=refresh_token", {
    method: "POST",
    body: { refresh_token: session.refresh_token },
  });
  const updated = persistSession(payload);
  if (!updated) throw new Error("Сервис авторизации не обновил сессию.");
  return updated;
}

export const supabaseAuth = {
  async signIn(identifier, password) {
    const normalized = String(identifier || "").trim().toLowerCase();
    if (!normalized || typeof password !== "string" || !password) {
      throw new Error("Введите логин или электронную почту и пароль.");
    }

    let payload;
    if (normalized.includes("@")) {
      payload = await authRequest("/auth/v1/token?grant_type=password", {
        method: "POST",
        body: { email: normalized, password },
      });
    } else {
      const response = await fetch(USERNAME_SIGN_IN_URL, {
        method: "POST",
        headers: {
          apikey: SUPABASE_PUBLISHABLE_KEY,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({ username: normalized, password }),
        cache: "no-store",
      });
      const result = await parseResponse(response);
      payload = result.session;
    }

    const session = persistSession(payload);
    if (!session) throw new Error("Supabase Auth не вернул активную сессию.");
    return session;
  },

  async getSession() {
    const session = readStoredSession();
    if (!session?.access_token || !session?.refresh_token) return null;

    if (session.expires_at > Math.floor(Date.now() / 1000) + 90) return session;

    try {
      return await refreshSession(session);
    } catch {
      window.localStorage.removeItem(SESSION_STORAGE_KEY);
      return null;
    }
  },

  async getUser() {
    const session = await this.getSession();
    if (!session) return null;

    try {
      return await authRequest("/auth/v1/user", {
        accessToken: session.access_token,
      });
    } catch (error) {
      if (error.status === 401 || error.status === 403) {
        window.localStorage.removeItem(SESSION_STORAGE_KEY);
        return null;
      }
      throw error;
    }
  },

  async checkAdminAccess() {
    const session = await this.getSession();
    if (!session) return false;

    const response = await fetch(ADMIN_ACCESS_URL, {
      method: "POST",
      headers: {
        apikey: SUPABASE_PUBLISHABLE_KEY,
        Authorization: `Bearer ${session.access_token}`,
        "Content-Type": "application/json",
      },
      body: "{}",
      cache: "no-store",
    });

    if (response.status === 403) return false;
    const payload = await parseResponse(response);
    return payload.is_admin === true;
  },

  async requestPasswordReset(email) {
    const normalized = String(email || "").trim().toLowerCase();
    if (!normalized || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(normalized)) {
      throw new Error("Введите корректный адрес электронной почты.");
    }

    return authRequest("/auth/v1/recover", {
      method: "POST",
      redirectTo: "https://raymondovich.ru/",
      body: { email: normalized },
    });
  },

  async signOut() {
    const session = await this.getSession();
    try {
      if (session) {
        await authRequest("/auth/v1/logout?scope=local", {
          method: "POST",
          accessToken: session.access_token,
        });
      }
    } finally {
      window.localStorage.removeItem(SESSION_STORAGE_KEY);
    }
  },
};
