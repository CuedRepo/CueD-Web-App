import { createClient } from "@supabase/supabase-js";
import { fail, ok, preflight, readJson } from "@/lib/api";

export const OPTIONS = preflight;

const anon = () =>
  createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!, { auth: { persistSession: false } });

/**
 * POST /api/v1/auth/verify  { email, code } — exchanges the emailed code for tokens.
 * Send the access_token as `Authorization: Bearer …` on /api/v1/studio/* calls.
 */
export async function POST(req: Request) {
  const { email, code } = await readJson<{ email: string; code: string }>(req);
  if (!process.env.NEXT_PUBLIC_SUPABASE_URL) return fail(503, "not_configured", "The database isn't connected yet.");
  if (!email || !code) return fail(400, "invalid_request", "email and code are required.");
  const { data, error } = await anon().auth.verifyOtp({ email: email.trim().toLowerCase(), token: code.trim(), type: "email" });
  if (error || !data.session) return fail(401, "invalid_code", "That code is wrong or has expired.");
  const s = data.session;
  return ok({ access_token: s.access_token, refresh_token: s.refresh_token, expires_at: s.expires_at, user: { id: s.user.id, email: s.user.email } });
}
