import "server-only";
import { getAdminSupabase } from "./admin";
import { sendEmail, siteUrl } from "./email";
import { chunk, digestHtml, digestSubject, followHtml, followSubject, followWelcomeHtml, isToken, oneClickUrl, welcomeHtml, type DigestWorkshop, type FollowWorkshop } from "./alerts";
import { nameKey } from "./artist-photos";
import { artistSlug } from "./artist-pages";
import { isAlmostFull, seatHtml, seatSubject, type SeatWorkshop } from "./seat-alerts";

/** The WhatsApp Channel link from NEXT_PUBLIC_WHATSAPP_CHANNEL_URL, or null (then it's hidden everywhere). */
export function whatsappChannelUrl(): string | null {
  const u = process.env.NEXT_PUBLIC_WHATSAPP_CHANNEL_URL?.trim();
  return u && /^https:\/\/(www\.)?(whatsapp\.com|chat\.whatsapp\.com|wa\.me)\//.test(u) ? u : null;
}

export type SubscribeResult = "subscribed" | "already" | "error";

type Db = NonNullable<ReturnType<typeof getAdminSupabase>>;
type Subscriber = { id: string; token: string; unsubscribed_at: string | null; digest?: boolean };

/** One subscriber by email, with the digest flag once migration 0045 has added it. */
async function readSubscriber(db: Db, email: string) {
  const r = await db.from("alert_subscribers").select("id, token, unsubscribed_at, digest").eq("email", email).maybeSingle();
  if (r.error?.code !== "42703") return r as { data: Subscriber | null; error: typeof r.error };
  return await db.from("alert_subscribers").select("id, token, unsubscribed_at").eq("email", email).maybeSingle() as { data: Subscriber | null; error: typeof r.error };
}

export type FollowResult = "followed" | "already" | "error";

/**
 * Follows an artist by email (no login): the email joins the alert list without the daily digest (unless it's
 * already on it), and gets an email when the artist has a new workshop (sendFollowAlerts). Needs migration 0045.
 */
export async function followArtist(email: string, name: string, slug: string): Promise<FollowResult> {
  const db = getAdminSupabase();
  if (!db) { console.error("[follow] SUPABASE_SERVICE_ROLE_KEY is not set"); return "error"; }
  const { data: have, error: readErr } = await readSubscriber(db, email);
  if (readErr) { console.error("[follow] read failed:", readErr.code, readErr.message); return "error"; }
  let sub = have;
  if (!sub) {
    const { data, error } = await db.from("alert_subscribers").insert({ email, source: `artist:${slug}`, digest: false }).select("id, token, unsubscribed_at").single();
    if (error) { console.error("[follow] save failed:", error.code, error.message); return "error"; }
    sub = data as Subscriber;
  } else if (sub.unsubscribed_at) {
    // Came back after unsubscribing: follow only, the digest stays off until they sign up for it again.
    const { error } = await db.from("alert_subscribers").update({ unsubscribed_at: null, digest: false }).eq("id", sub.id);
    if (error) { console.error("[follow] save failed:", error.code, error.message); return "error"; }
  }
  const key = nameKey(name);
  const { error } = await db.from("artist_follows").insert({ subscriber_id: sub.id, name_key: key, name: name.slice(0, 160) });
  if (error?.code === "23505") return "already";
  if (error) { console.error("[follow] save failed:", error.code, error.message); return "error"; }
  const site = siteUrl();
  await sendEmail({ to: email, subject: `You're following ${name} on cueD`, html: followWelcomeHtml(name, `${site}/artists/${encodeURIComponent(slug)}`, site, sub.token) });
  return "followed";
}

/** How many people follow each artist (by name key), for the artist page. 0 before migration 0045. */
export async function followerCount(name: string): Promise<number> {
  const db = getAdminSupabase();
  if (!db) return 0;
  const { count } = await db.from("artist_follows").select("subscriber_id", { count: "exact", head: true }).eq("name_key", nameKey(name));
  return count ?? 0;
}

export type FollowAlertResult = { ok: boolean; follows: number; emails: number; sent: number; failed: number; error?: string };

/**
 * Emails each follower the new workshops (added in the last 3 days, after they followed or were last told) of the
 * artists they follow, one email per person a day at most. Run by the alerts cron after the digest.
 */
export async function sendFollowAlerts(): Promise<FollowAlertResult> {
  const db = getAdminSupabase();
  const none = { follows: 0, emails: 0, sent: 0, failed: 0 };
  if (!db) return { ok: false, ...none, error: "SUPABASE_SERVICE_ROLE_KEY is not set" };
  const started = new Date();
  const { data: fs, error: fErr } = await db.from("artist_follows")
    .select("subscriber_id, name_key, name, created_at, last_sent_at, sub:alert_subscribers!inner(email, token, unsubscribed_at)")
    .is("sub.unsubscribed_at", null).limit(5000);
  if (fErr) return { ok: false, ...none, error: fErr.code === "42P01" ? "Run migration 0045 first" : fErr.message };
  type F = { subscriber_id: string; name_key: string; name: string; created_at: string; last_sent_at: string | null; sub: { email: string; token: string } };
  const follows = (fs ?? []) as unknown as F[];
  if (!follows.length) return { ok: true, ...none };

  const { data: ws, error: wErr } = await db.from("workshops")
    .select("id, title, choreographer_name, collab_name, song, starts_at, price_inr, external_source, created_at, studio:studios!inner(slug, name, area)")
    .eq("status", "approved").eq("is_sample", false)
    .gt("created_at", new Date(started.getTime() - 3 * 86_400_000).toISOString())
    .gt("starts_at", started.toISOString())
    .order("starts_at").limit(300);
  if (wErr) return { ok: false, ...none, follows: follows.length, error: wErr.message };
  const byArtist = new Map<string, FollowWorkshop[]>();
  for (const w of (ws ?? []) as unknown as FollowWorkshop[]) {
    for (const n of w.collab_name ? [w.choreographer_name, w.collab_name] : [w.choreographer_name]) {
      const k = nameKey(n);
      byArtist.set(k, [...(byArtist.get(k) ?? []), w]);
    }
  }
  // Per person: each followed artist with the workshops added since they followed or were last emailed about them.
  const people = new Map<string, { email: string; token: string; groups: [string, string, FollowWorkshop[]][]; keys: string[] }>();
  const site = siteUrl();
  for (const f of follows) {
    const after = Date.parse(f.last_sent_at ?? f.created_at);
    const fresh = (byArtist.get(f.name_key) ?? []).filter((w) => Date.parse(w.created_at) > after);
    if (!fresh.length) continue;
    const p = people.get(f.subscriber_id) ?? { email: f.sub.email, token: f.sub.token, groups: [], keys: [] };
    p.groups.push([f.name, `${site}/artists/${encodeURIComponent(artistSlug(f.name))}`, fresh]);
    p.keys.push(f.name_key);
    people.set(f.subscriber_id, p);
  }
  let sent = 0, failed = 0;
  for (const [id, p] of people) {
    const [first] = p.groups;
    const subject = p.groups.length === 1 ? followSubject(first[0], first[2]) : `New workshops from ${p.groups.length} artists you follow`;
    if (await sendEmail({ to: p.email, subject, html: followHtml(p.groups, site, p.token) })) {
      sent++;
      await db.from("artist_follows").update({ last_sent_at: started.toISOString() }).eq("subscriber_id", id).in("name_key", p.keys);
    } else failed++;
    await sleep(250); // stay under Resend's requests-per-second limit
  }
  return { ok: failed === 0 || sent > 0, follows: follows.length, emails: people.size, sent, failed };
}

/**
 * Adds an email to the alert list, or brings back one that unsubscribed. One row per email (unique), so signing up
 * twice changes nothing. New and returning subscribers get a short welcome email with the one-tap unsubscribe link.
 */
export async function subscribe(email: string, source: string): Promise<SubscribeResult> {
  const db = getAdminSupabase();
  if (!db) { console.error("[alerts] SUPABASE_SERVICE_ROLE_KEY is not set"); return "error"; }
  const { data: have, error: readErr } = await readSubscriber(db, email);
  if (readErr) { console.error("[alerts] read failed:", readErr.code, readErr.message); return "error"; }
  // Someone who only follows artists (0045) is on the list without the digest: signing up turns the digest on.
  if (have && !have.unsubscribed_at && have.digest !== false) return "already";
  const { data, error } = have
    ? await db.from("alert_subscribers").update({ unsubscribed_at: null, source, ...(have.digest === false ? { digest: true } : {}) }).eq("email", email).select("token").single()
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
    // Follow-only subscribers (digest false, migration 0045) get only their artists' emails.
    const q = (withDigest: boolean) => {
      const b = db.from("alert_subscribers").select("email, token").is("unsubscribed_at", null);
      return (withDigest ? b.neq("digest", false) : b).order("created_at").range(page * 1000, page * 1000 + 999);
    };
    let { data, error } = await q(true);
    if (error?.code === "42703") ({ data, error } = await q(false));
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

export type SeatAlertResult = { ok: boolean; workshops: number; emails: number; sent: number; failed: number; error?: string };

/** Resend's free plan sends 100 emails a day; keep some for booking tickets and studio notices. */
export const DAILY_EMAIL_BUDGET = 85;

/**
 * "Almost full" emails (migration 0048): for each workshop with a live seat count that is nearly full
 * (lib/seat-alerts.ts), tells the people who follow its artist and then the digest subscribers, each person once
 * per workshop (seat_alerts_sent) and in one email a run. Sends at most `budget` emails: the alerts cron passes
 * what's left of the day's Resend quota after the digest and follow emails; followers go first.
 */
export async function sendSeatAlerts(budget: number): Promise<SeatAlertResult> {
  const db = getAdminSupabase();
  const none = { workshops: 0, emails: 0, sent: 0, failed: 0 };
  if (!db) return { ok: false, ...none, error: "SUPABASE_SERVICE_ROLE_KEY is not set" };
  const now = Date.now();
  const { data: ws, error: wErr } = await db.from("workshops")
    .select("id, title, choreographer_name, collab_name, song, starts_at, price_inr, external_source, capacity, seats_filled, studio:studios!inner(slug, name, area)")
    .eq("status", "approved").eq("is_sample", false).not("capacity", "is", null)
    .gt("starts_at", new Date(now).toISOString()).lt("starts_at", new Date(now + 21 * 86_400_000).toISOString())
    .order("starts_at").limit(300);
  if (wErr) return { ok: false, ...none, error: wErr.message };
  const full = ((ws ?? []) as unknown as SeatWorkshop[]).filter((w) => isAlmostFull(w, now));
  if (!full.length || budget < 1) return { ok: true, ...none, workshops: full.length };

  const { data: told, error: tErr } = await db.from("seat_alerts_sent").select("subscriber_id, workshop_id").in("workshop_id", full.map((w) => w.id)).limit(20000);
  if (tErr) return { ok: false, ...none, workshops: full.length, error: tErr.code === "42P01" ? "Run migration 0048 first" : tErr.message };
  const already = new Set((told ?? []).map((t) => `${t.subscriber_id}:${t.workshop_id}`));

  type Person = { email: string; token: string; ws: SeatWorkshop[]; follower: boolean };
  const people = new Map<string, Person>();
  const add = (id: string, email: string, token: string, w: SeatWorkshop, follower: boolean) => {
    if (already.has(`${id}:${w.id}`)) return;
    const p = people.get(id) ?? { email, token, ws: [], follower };
    p.follower ||= follower;
    if (!p.ws.some((x) => x.id === w.id)) p.ws.push(w);
    people.set(id, p);
  };
  // Followers of each workshop's artists (0045; skipped before that migration).
  const keys = [...new Set(full.flatMap((w) => [w.choreographer_name, w.collab_name].filter(Boolean).map((n) => nameKey(n as string))))];
  const { data: fs } = await db.from("artist_follows")
    .select("subscriber_id, name_key, sub:alert_subscribers!inner(email, token, unsubscribed_at)")
    .in("name_key", keys).is("sub.unsubscribed_at", null).limit(5000);
  for (const f of (fs ?? []) as unknown as { subscriber_id: string; name_key: string; sub: { email: string; token: string } }[]) {
    for (const w of full) if ([w.choreographer_name, w.collab_name].some((n) => n && nameKey(n) === f.name_key)) add(f.subscriber_id, f.sub.email, f.sub.token, w, true);
  }
  // Then the digest subscribers (follow-only people, digest false, aren't on it).
  let { data: subs, error: sErr } = await db.from("alert_subscribers").select("id, email, token").is("unsubscribed_at", null).neq("digest", false).order("created_at").limit(2000);
  if (sErr?.code === "42703") ({ data: subs, error: sErr } = await db.from("alert_subscribers").select("id, email, token").is("unsubscribed_at", null).order("created_at").limit(2000));
  for (const s of (subs ?? []) as { id: string; email: string; token: string }[]) for (const w of full) add(s.id, s.email, s.token, w, false);

  const queue = [...people.entries()].sort(([, a], [, b]) => Number(b.follower) - Number(a.follower)).slice(0, budget);
  const site = siteUrl();
  let sent = 0, failed = 0;
  for (const [id, p] of queue) {
    p.ws.sort((a, b) => Date.parse(a.starts_at) - Date.parse(b.starts_at));
    if (await sendEmail({ to: p.email, subject: seatSubject(p.ws), html: seatHtml(p.ws, site, p.token) })) {
      sent++;
      await db.from("seat_alerts_sent").upsert(p.ws.map((w) => ({ subscriber_id: id, workshop_id: w.id })), { onConflict: "subscriber_id,workshop_id", ignoreDuplicates: true });
    } else failed++;
    await sleep(250);
  }
  return { ok: failed === 0 || sent > 0, workshops: full.length, emails: people.size, sent, failed };
}
