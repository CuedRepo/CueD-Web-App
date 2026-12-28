import "server-only";
import { createHash } from "node:crypto";
import { getAdminSupabase } from "./admin";

// Limits on emails strangers can make cueD send (28 Dec 2026: Resend's 100-a-day quota ran out). Each kind of email
// has a limit per visitor and per address over a rolling hour, so one visitor can't send to many addresses and many
// visitors can't flood one address. The visitor is a hash of their IP (Vercel sets x-forwarded-for; the client can't
// choose its first entry), never the IP itself. Counts live in public.email_limits (migration 0051); until it's run,
// or if the database can't be read, nothing is blocked.

export type EmailKind = "welcome" | "signin" | "reset";

/** Per rolling hour: [per visitor, per address]. */
export const EMAIL_LIMITS: Record<EmailKind, [number, number]> = {
  // Alert sign-up and Follow welcomes together: a person signs up and follows a few artists, not dozens.
  welcome: [6, 4],
  // Sign-in codes: a few tries for a typo or a slow inbox.
  signin: [5, 3],
  reset: [3, 2],
};
const HOUR = 3600_000;

/** The visitor's key from the request headers: a short hash of the first x-forwarded-for entry, or null. */
export function visitorKey(h: Headers): string | null {
  const ip = (h.get("x-forwarded-for")?.split(",")[0] ?? h.get("x-real-ip") ?? "").trim();
  if (!ip) return null;
  const salt = process.env.CRON_SECRET ?? "cued";
  return createHash("sha256").update(`${salt}:${ip}`).digest("base64url").slice(0, 22);
}

/** The keys a send counts against, e.g. ["signin:ip:abc…", "signin:to:a@b.in"]. */
export function limitKeys(kind: EmailKind, visitor: string | null, to: string): string[] {
  return [visitor ? `${kind}:ip:${visitor}` : null, `${kind}:to:${to.trim().toLowerCase().slice(0, 254)}`].filter((k): k is string => !!k);
}

/** Whether any key has reached its limit, given recent counts per key. */
export function overLimit(kind: EmailKind, counts: Record<string, number>): boolean {
  const [perVisitor, perAddress] = EMAIL_LIMITS[kind];
  return Object.entries(counts).some(([k, n]) => n >= (k.includes(":ip:") ? perVisitor : perAddress));
}

/**
 * Counts this email against the limits and says whether it may go out. True: send it (it's been counted). False: the
 * visitor or address is over the limit for this hour; don't send. Never throws; allows when it can't check.
 */
export async function allowEmail(kind: EmailKind, h: Headers, to: string): Promise<boolean> {
  const db = getAdminSupabase();
  if (!db) return true;
  const keys = limitKeys(kind, visitorKey(h), to);
  try {
    const since = new Date(Date.now() - HOUR).toISOString();
    const { data, error } = await db.from("email_limits").select("key").in("key", keys).gte("at", since).limit(200);
    if (error) return true; // 0051 not run yet, or a hiccup: don't block real people
    const counts: Record<string, number> = Object.fromEntries(keys.map((k) => [k, 0]));
    for (const r of (data ?? []) as { key: string }[]) counts[r.key] = (counts[r.key] ?? 0) + 1;
    if (overLimit(kind, counts)) return false;
    await db.from("email_limits").insert(keys.map((key) => ({ key })));
    // Now and then, clear rows older than a day so the table stays small.
    if (Math.random() < 0.05) await db.from("email_limits").delete().lt("at", new Date(Date.now() - 24 * HOUR).toISOString());
    return true;
  } catch {
    return true;
  }
}
