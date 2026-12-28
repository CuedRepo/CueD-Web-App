import { fail, ok, preflight, readJson } from "@/lib/api";
import { anonClient, isStudioEmail, STUDIO_ONLY_PASSWORD } from "@/lib/auth";
import { phoneSignInOn } from "@/lib/site-settings";
import { allowEmail } from "@/lib/email-limit";

export const OPTIONS = preflight;

/**
 * POST /api/v1/auth/otp  { email } or { phone, name? } — sends a 6-digit sign-in code by email or SMS.
 * Creates a dancer account if it's new. SMS works only while an admin has phone sign-in turned on (it needs an SMS provider in Supabase).
 */
export async function POST(req: Request) {
  const { email, phone, name } = await readJson<{ email: string; phone: string; name: string }>(req);
  if (!process.env.NEXT_PUBLIC_SUPABASE_URL) return fail(503, "not_configured", "The database isn't connected yet.");
  const data = name?.trim() ? { full_name: name.trim().slice(0, 80) } : undefined;
  const db = anonClient();
  if (phone && !(await phoneSignInOn())) return fail(400, "phone_signin_off", "Phone sign-in isn't available yet. Use your email instead.");
  if (phone) {
    const d = String(phone).replace(/\D/g, "");
    const e164 = d.length === 10 ? `+91${d}` : d.length === 12 && d.startsWith("91") ? `+${d}` : "";
    if (!e164) return fail(400, "invalid_phone", "Enter a 10-digit Indian mobile number.");
    if (!(await allowEmail("signin", req.headers, e164))) return fail(429, "too_many", "Too many codes asked for. Try again in an hour.");
    const { error } = await db.auth.signInWithOtp({ phone: e164, options: { data, shouldCreateUser: true } });
    if (error) return fail(429, "otp_failed", "Couldn't send the code. Wait a minute and try again.");
    return ok({ sent: true, channel: "sms", to: e164 });
  }
  if (!email || !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) return fail(400, "invalid_email", "Enter a valid email or phone.");
  if (await isStudioEmail(email)) return fail(403, "studio_password_only", STUDIO_ONLY_PASSWORD);
  if (!(await allowEmail("signin", req.headers, email))) return fail(429, "too_many", "Too many codes asked for. Try again in an hour.");
  const { error } = await db.auth.signInWithOtp({ email: email.trim().toLowerCase(), options: { data, shouldCreateUser: true } });
  if (error) return fail(429, "otp_failed", "Couldn't send the code. Wait a minute and try again.");
  return ok({ sent: true, channel: "email" });
}
