import { createClient } from "@supabase/supabase-js";

export function getServerConfig() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL ?? process.env.SUPABASE_URL;
  const publishableKey = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY ?? process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  if (!url || !publishableKey) throw new Error("Supabase is not configured.");
  return { url, publishableKey };
}

export function createUserServerClient(accessToken: string) {
  const { url, publishableKey } = getServerConfig();
  return createClient(url, publishableKey, {
    auth: { persistSession: false, autoRefreshToken: false },
    global: { headers: { Authorization: `Bearer ${accessToken}` } },
  });
}

export function createAdminServerClient() {
  const { url } = getServerConfig();
  const key = process.env.SUPABASE_SECRET_KEY ?? process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!key) throw new Error("Supabase server key is not configured.");
  if (key.startsWith("sb_publishable_")) throw new Error("Supabase server key is using a public publishable key. Configure SUPABASE_SECRET_KEY on the backend.");
  return createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } });
}

export async function requireUser(request: Request) {
  const token = request.headers.get("authorization")?.replace(/^Bearer\s+/i, "");
  if (!token) return null;
  const supabase = createUserServerClient(token);
  const { data, error } = await supabase.auth.getUser(token);
  return error || !data.user ? null : { user: data.user, supabase, token };
}
