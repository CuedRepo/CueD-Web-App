import { createClient } from "@supabase/supabase-js";
import { fail, ok, preflight, readJson } from "@/lib/api";

export const OPTIONS = preflight;

/** POST /api/v1/auth/refresh  { refresh_token } — new tokens before the access token expires (1 hour). */
export async function POST(req: Request) {
  const { refresh_token } = await readJson<{ refresh_token: string }>(req);
  if (!process.env.NEXT_PUBLIC_SUPABASE_URL) return fail(503, "not_configured", "The database isn't connected yet.");
  if (!refresh_token) return fail(400, "invalid_request", "refresh_token is required.");
  const db = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!, { auth: { persistSession: false } });
  const { data, error } = await db.auth.refreshSession({ refresh_token });
  if (error || !data.session) return fail(401, "invalid_token", "Sign in again.");
  const s = data.session;
  return ok({ access_token: s.access_token, refresh_token: s.refresh_token, expires_at: s.expires_at });
}
