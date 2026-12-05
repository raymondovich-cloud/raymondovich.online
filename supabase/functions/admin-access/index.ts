import { createClient } from "https://esm.sh/@supabase/supabase-js@2.119.0";

const allowedOrigins = new Set([
  "https://raymondovich.online",
  "https://www.raymondovich.online",
]);

const ADMIN_USER_ID = "dcd07320-8727-4a12-b865-58aed64aa2a0";

function corsHeaders(origin: string | null) {
  const headers: Record<string, string> = {
    "Access-Control-Allow-Headers": "authorization, apikey, x-client-info, content-type",
    "Access-Control-Allow-Methods": "POST, OPTIONS",
    "Cache-Control": "no-store",
    "Vary": "Origin",
  };
  if (origin && allowedOrigins.has(origin)) {
    headers["Access-Control-Allow-Origin"] = origin;
  }
  return headers;
}

Deno.serve(async (req: Request) => {
  const origin = req.headers.get("origin");
  const headers = corsHeaders(origin);
  const json = (body: unknown, status = 200) =>
    new Response(JSON.stringify(body), {
      status,
      headers: { ...headers, "Content-Type": "application/json" },
    });

  if (req.method === "OPTIONS") {
    if (origin && !allowedOrigins.has(origin)) {
      return new Response("Origin not allowed", { status: 403 });
    }
    return new Response("ok", { headers });
  }

  if (req.method !== "POST") return json({ error: "Method not allowed" }, 405);
  if (origin && !allowedOrigins.has(origin)) return json({ error: "Origin not allowed" }, 403);

  const authorization = req.headers.get("Authorization");
  const token = authorization?.match(/^Bearer\s+(.+)$/i)?.[1];
  if (!token) return json({ error: "Authentication required" }, 401);

  const supabaseUrl = Deno.env.get("SUPABASE_URL");
  const anonKey = Deno.env.get("SUPABASE_ANON_KEY");
  if (!supabaseUrl || !anonKey) {
    console.error("Supabase Auth environment is not configured.");
    return json({ error: "Access verification is temporarily unavailable" }, 503);
  }

  const supabase = createClient(supabaseUrl, anonKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });

  const { data, error } = await supabase.auth.getUser(token);
  if (error || !data.user) return json({ error: "Invalid session" }, 401);

  const isAdmin = data.user.id === ADMIN_USER_ID;
  if (!isAdmin) return json({ is_admin: false }, 403);

  return json({ is_admin: true });
});
