import { getSupabase } from "@/lib/supabase";
import { fail, ok, preflight, readJson } from "@/lib/api";

export const OPTIONS = preflight;

/** POST /api/v1/auth/otp  { email } — emails a 6-digit sign-in code (creates a dancer account if new). */
export async function POST(req: Request) {
  const { email } = await readJson<{ email: string }>(req);
  if (!email || !email.includes("@")) return fail(400, "invalid_email", "Enter a valid email.");
  const db = await getSupabase();
  if (!db) return fail(503, "not_configured", "The database isn't connected yet.");
  const { error } = await db.auth.signInWithOtp({ email: email.trim().toLowerCase(), options: { shouldCreateUser: true } });
  if (error) return fail(429, "otp_failed", "Couldn't send the code. Wait a minute and try again.");
  return ok({ sent: true });
}
