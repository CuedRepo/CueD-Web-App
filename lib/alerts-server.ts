import "server-only";
import { getAdminSupabase } from "./admin";
import { sendEmail, siteUrl } from "./email";
import { chunk, digestHtml, digestSubject, isToken, oneClickUrl, welcomeHtml, type DigestWorkshop } from "./alerts";

/** The WhatsApp Channel link from NEXT_PUBLIC_WHATSAPP_CHANNEL_URL, or null (then it's hidden everywhere). */
export function whatsappChannelUrl(): string | null {
  const u = process.env.NEXT_PUBLIC_WHATSAPP_CHANNEL_URL?.trim();
  return u && /^https:\/\/(www\.)?(whatsapp\.com|chat\.whatsapp\.com|wa\.me)\//.test(u) ? u : null;
}

export type SubscribeResult = "subscribed" | "already" | "error";

/**
 * Adds an email to the alert list, or brings back one that unsubscribed. One row per email (unique), so signing up
 * twice changes nothing. New and returning subscribers get a short welcome email with the one-tap unsubscribe link.
 */
export async function subscribe(email: string, source: string): Promise<SubscribeResult> {
  const db = getAdminSupabase();
  if (!db) { console.error("[alerts] SUPABASE_SERVICE_ROLE_KEY is not set"); return "error"; }
  const { data: have, error: readErr } = await db.from("alert_subscribers").select("token, unsubscribed_at").eq("email", email).maybeSingle();
  if (readErr) { console.error("[alerts] read failed:", readErr.code, readErr.message); return "error"; }
  if (have && !have.unsubscribed_at) return "already";
  const { data, error } = have
    ? await db.from("alert_subscribers").update({ unsubscribed_at: null, source }).eq("email", email).select("token").single()
    : await db.from("alert_subscribers").insert({ email, source }).select("token").single();
  if (error?.code === "23505") return "already"; // two sign-ups at once: the other one won
  if (error) { console.error("[alerts] save failed:", error.code, error.message); return "error"; }
  const site = siteUrl();
  await sendEmail({ to: email, subject: "You're on the list for new workshop drops", html: welcomeHtml(site, data.token as string, whatsappChannelUrl()) });
  return "subscribed";
}

/** The subscriber for an unsubscribe link, or null. */
export async function findByToken(token: string) {
  const db = getAdminSupabase();
  if (!db || !isToken(token)) return null;
  const { data } = await db.from("alert_subscribers").select("email, unsubscribed_at").eq("token", token).maybeSingle();
  return data as { email: string; unsubscribed_at: string | null } | null;
}

/** Turns alerts off for the link's subscriber. True when the token matched (already off counts). */
export async function unsubscribe(token: string): Promise<boolean> {
  const db = getAdminSupabase();
  if (!db || !isToken(token)) return false;
  const { data, error } = await db.from("alert_subscribers")
    .update({ unsubscribed_at: new Date().toISOString() })
    .eq("token", token).is("unsubscribed_at", null).select("id");
  if (error) return false;
  return Boolean(data?.length) || Boolean(await findByToken(token));
}

/** Numbers for /admin. Null when the tables don't exist yet (migration 0036 not run). */
export async function alertStats() {
  const db = getAdminSupabase();
  if (!db) return null;
  const week = new Date(Date.now() - 7 * 86_400_000).toISOString();
  const [active, recent, left, last] = await Promise.all([
    db.from("alert_subscribers").select("id", { count: "exact", head: true }).is("unsubscribed_at", null),
    db.from("alert_subscribers").select("id", { count: "exact", head: true }).is("unsubscribed_at", null).gte("created_at", week),
    db.from("alert_subscribers").select("id", { count: "exact", head: true }).not("unsubscribed_at", "is", null),
    db.from("alert_digests").select("started_at, workshops, recipients, sent, failed, ok, error").order("started_at", { ascending: false }).limit(5),
  ]);
  if (active.error) return null;
  return {
    subscribers: active.count ?? 0,
    new_this_week: recent.count ?? 0,
    unsubscribed: left.count ?? 0,
    digests: (last.data ?? []) as { started_at: string; workshops: number; recipients: number; sent: number; failed: number; ok: boolean; error: string | null }[],
  };
}

export type DigestResult = { ok: boolean; workshops: number; recipients: number; sent: number; failed: number; error?: string };

const BATCH = 100; // Resend's batch API limit per call
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

/**
 * Emails every subscriber the workshops added since the last digest (imported listings included), soonest first.
 * Sends nothing on a day with no new workshops. Each person gets their own email (their own unsubscribe link),
 * 100 to a Resend batch call. Records the run in alert_digests, so the next digest starts where this one ended.
 */
export async function sendDigest(): Promise<DigestResult> {
  const db = getAdminSupabase();
  const apiKey = process.env.RESEND_API_KEY;
  const from = process.env.NOTIFY_FROM_EMAIL;
  const none = { workshops: 0, recipients: 0, sent: 0, failed: 0 };
  if (!db) return { ok: false, ...none, error: "SUPABASE_SERVICE_ROLE_KEY is not set" };
  if (!apiKey || !from) return { ok: false, ...none, error: "RESEND_API_KEY or NOTIFY_FROM_EMAIL is not set" };

  const started = new Date();
  const { data: prev, error: prevErr } = await db.from("alert_digests").select("started_at").eq("ok", true).order("started_at", { ascending: false }).limit(1).maybeSingle();
  if (prevErr) return { ok: false, ...none, error: "Run migration 0036 first" };
  // From the last good run, but never more than 3 days back (first run, or after an outage).
  const floor = started.getTime() - 3 * 86_400_000;
  const since = new Date(Math.max(prev ? Date.parse(prev.started_at as string) : started.getTime() - 86_400_000, floor)).toISOString();

  const { data: ws, error: wErr } = await db.from("workshops")
    .select("id, title, choreographer_name, song, starts_at, price_inr, external_source, studio:studios!inner(slug, name, area)")
    .eq("status", "approved").eq("is_sample", false)
    .gt("created_at", since).lte("created_at", started.toISOString())
    .gt("starts_at", started.toISOString())
    .order("starts_at").limit(30);
  const record = async (r: DigestResult) => {
    await db.from("alert_digests").insert({ started_at: started.toISOString(), since, workshops: r.workshops, recipients: r.recipients, sent: r.sent, failed: r.failed, ok: r.ok, error: r.error ?? null });
    return r;
  };
  if (wErr) return record({ ok: false, ...none, error: wErr.message });
  const workshops = (ws ?? []) as unknown as DigestWorkshop[];
  if (!workshops.length) return record({ ok: true, ...none });

  const subs: { email: string; token: string }[] = [];
  for (let page = 0; ; page++) {
    const { data, error } = await db.from("alert_subscribers").select("email, token").is("unsubscribed_at", null).order("created_at").range(page * 1000, page * 1000 + 999);
    if (error) return record({ ok: false, ...none, workshops: workshops.length, error: error.message });
    subs.push(...((data ?? []) as { email: string; token: string }[]));
    if (!data || data.length < 1000) break;
  }
  if (!subs.length) return record({ ok: true, ...none, workshops: workshops.length });

  const site = siteUrl();
  const whatsapp = whatsappChannelUrl();
  const subject = digestSubject(workshops.length, workshops[0]);
  let sent = 0, failed = 0;
  let lastError: string | undefined;
  for (const [i, group] of chunk(subs, BATCH).entries()) {
    if (i) await sleep(600); // stay under Resend's requests-per-second limit
    const emails = group.map((s) => ({
      from, to: [s.email], subject,
      html: digestHtml(workshops, site, s.token, whatsapp),
      // One-click unsubscribe from the mail app itself (Gmail and Yahoo expect this on bulk mail).
      headers: { "List-Unsubscribe": `<${oneClickUrl(site, s.token)}>`, "List-Unsubscribe-Post": "List-Unsubscribe=One-Click" },
    }));
    try {
      const res = await fetch("https://api.resend.com/emails/batch", {
        method: "POST",
        headers: { "content-type": "application/json", authorization: `Bearer ${apiKey}` },
        body: JSON.stringify(emails),
      });
      if (res.ok) {
        sent += group.length;
        await db.from("alert_subscribers").update({ last_sent_at: started.toISOString() }).in("email", group.map((s) => s.email));
      } else {
        failed += group.length;
        const body = await res.json().catch(() => null) as { message?: string } | null;
        lastError = `Resend ${res.status}: ${body?.message ?? res.statusText}`;
        if (res.status === 429) { failed += subs.length - sent - failed; break; } // daily quota or rate limit: stop
      }
    } catch (e) {
      failed += group.length;
      lastError = e instanceof Error ? e.message : "network error";
    }
  }
  // A run where nobody got the email isn't "done": the next run picks up the same workshops.
  return record({ ok: sent > 0, workshops: workshops.length, recipients: subs.length, sent, failed, error: lastError });
}
