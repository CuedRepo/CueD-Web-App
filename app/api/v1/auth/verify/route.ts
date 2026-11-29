import { fail, ok, preflight, readJson } from "@/lib/api";
import { anonClient, isStudioUser, markSignupSource, platformOf, sessionBody, STUDIO_ONLY_PASSWORD } from "@/lib/auth";

export const OPTIONS = preflight;

/**
 * POST /api/v1/auth/verify  { email, code } or { phone, code } — exchanges the code for tokens.
 * Send the access_token as `Authorization: Bearer …` on signed-in calls.
 */
export async function POST(req: Request) {
  const { email, phone, code } = await readJson<{ email: string; phone: string; code: string }>(req);
  if (!process.env.NEXT_PUBLIC_SUPABASE_URL) return fail(503, "not_configured", "The database isn't connected yet.");
  if ((!email && !phone) || !code) return fail(400, "invalid_request", "email or phone, and code, are required.");
  const token = String(code).replace(/\D/g, "");
  const db = anonClient();
  const { data, error } = phone
    ? await db.auth.verifyOtp({ phone: String(phone), token, type: "sms" })
    : await db.auth.verifyOtp({ email: String(email).trim().toLowerCase(), token, type: "email" });
  if (error || !data.session) return fail(401, "invalid_code", "That code is wrong or has expired.");
  if (await isStudioUser(data.session.user.id)) {
    await db.auth.signOut(); // studios sign in with their password only (POST /auth/studio)
    return fail(403, "studio_password_only", STUDIO_ONLY_PASSWORD);
  }
  await markSignupSource(data.session.user.id, platformOf(req));
  return ok(sessionBody(data.session));
}
