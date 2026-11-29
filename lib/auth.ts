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
