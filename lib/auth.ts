import "server-only";
import { createClient, type Session } from "@supabase/supabase-js";
import { getAdminSupabase } from "./admin";
import { adminEmails } from "./supabase";

/**
 * Studios type a short password (for now, their studio name). Supabase requires at least 6 characters,
 * so the stored password is this fixed prefix plus what the studio typed. Every studio password path
 * (sign-in, change, reset, API) goes through here so the two always match.
 */
export const studioAuthPassword = (typed: string) => `wknd-studio::${typed}`;

/** A Supabase client with no stored session, for one-off auth calls (token sign-in, password checks). */
export const anonClient = () =>
  createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!, { auth: { persistSession: false } });

/** Finds the login email for a studio name (case-insensitive). Server-only: uses the service role. */
export async function studioLoginEmail(username: string): Promise<{ email: string; studioId: string; name: string } | null> {
  const db = getAdminSupabase();
  const u = username.trim().toLowerCase();
  if (!db || !u) return null;
  const { data } = await db.from("studios").select("id, name, login_email").not("login_email", "is", null);
  const hit = (data ?? []).find((s) => String(s.name).trim().toLowerCase() === u);
  return hit ? { email: hit.login_email as string, studioId: hit.id as string, name: hit.name as string } : null;
}

/**
 * True if this email belongs to a site admin: listed in ADMIN_EMAILS, or a profile with role 'admin'.
 * An ADMIN_EMAILS address with no account yet gets one (no password), so the set-password email can reach it.
 */
export async function isSiteAdminEmail(email: string): Promise<boolean> {
  const db = getAdminSupabase();
  const e = email.trim().toLowerCase();
  if (!db || !e) return false;
  if (adminEmails().includes(e)) {
    await db.auth.admin.createUser({ email: e, email_confirm: true }); // fails harmlessly if the account exists
    return true;
  }
  const { data } = await db.from("profiles").select("id").eq("email", e).eq("role", "admin").limit(1);
  return Boolean(data?.length);
}

export const PLATFORMS =["web", "android", "ios"] as const;
export type Platform = (typeof PLATFORMS)[number];
/** Reads the calling app from `X-Client-Platform` (android / ios); anything else counts as web. */
export const platformOf = (req: Request, fallback?: unknown): Platform => {
  const v = String(req.headers.get("x-client-platform") ?? fallback ?? "").toLowerCase();
  return (PLATFORMS as readonly string[]).includes(v) ? (v as Platform) : "web";
};

export const sessionBody = (s: Session) => ({
  access_token: s.access_token, refresh_token: s.refresh_token, expires_at: s.expires_at,
  user: { id: s.user.id, email: s.user.email ?? null, phone: s.user.phone ?? null },
});

/** Records which app a dancer first signed in from (only fills an empty value). */
export async function markSignupSource(userId: string, platform: Platform) {
  const db = getAdminSupabase();
  if (!db) return;
  await db.from("profiles").update({ signup_source: platform }).eq("id", userId).is("signup_source", null);
}

/* ---------- Studio sign-in rules: password only, and passwords that are hard to guess ---------- */

/** True if this email is a studio's login (studios sign in with their password only, never a code). */
export async function isStudioEmail(email: string): Promise<boolean> {
  const db = getAdminSupabase();
  const e = email.trim().toLowerCase();
  if (!db || !e) return false;
  const { data } = await db.from("studios").select("id").ilike("login_email", e).limit(1);
  return Boolean(data?.length);
}

/** True if this account is a studio login. Used to refuse code, Google and Apple sign-ins for studios. */
export async function isStudioUser(userId: string): Promise<boolean> {
  const db = getAdminSupabase();
  if (!db) return false;
  const { data } = await db.from("profiles").select("role").eq("id", userId).maybeSingle();
  return data?.role === "studio";
}

export const STUDIO_ONLY_PASSWORD = "This is a studio login. Sign in under Studio with your password, or use Forgot password.";

const COMMON = new Set([
  "password", "password1", "password123", "passw0rd", "12345678", "123456789", "1234567890", "11111111", "00000000",
  "qwerty123", "qwertyuiop", "1q2w3e4r", "abc12345", "abcd1234", "iloveyou", "welcome1", "welcome123", "admin123",
  "letmein1", "dance123", "dancer123", "studio123", "india123", "bangalore", "bengaluru", "test1234", "changeme",
]);

export type PwProblem = "short" | "weak" | "common" | "name" | "same";
export const PW_MESSAGES: Record<PwProblem, string> = {
  short: "Use at least 8 characters for the new password.",
  weak: "Use at least one letter and one number.",
  common: "That password is too common. Pick something harder to guess.",
  name: "Don't use your studio name in the password.",
  same: "The new password must be different from the current one.",
};
export const PASSWORD_HINT = "At least 8 characters, with a letter and a number. Not your studio name or a common password.";

/** Why a new password isn't acceptable, or null if it's fine. */
export function passwordProblem(pw: string, opts: { studioName?: string | null; current?: string } = {}): PwProblem | null {
  if (pw.length < 8) return "short";
  if (!/\p{L}/u.test(pw) || !/\d/.test(pw)) return "weak";
  const plain = pw.toLowerCase();
  if (COMMON.has(plain)) return "common";
  const name = (opts.studioName ?? "").toLowerCase().replace(/[^\p{L}\p{N}]/gu, "");
  if (name.length >= 3 && plain.replace(/[^\p{L}\p{N}]/gu, "").includes(name)) return "name";
  if (opts.current !== undefined && pw === opts.current) return "same";
  return null;
}
