import "server-only";
import { getAdminSupabase } from "./admin";
import { VINS_LISTING_URL, VINS_ORIGIN, eventLinks, parseEventPage, type VinsSession } from "./import-vins";

// The daily import of Vins Dance Co's workshops (Vercel cron → app/api/cron/import-vins, or "Run now" in /admin).
// It runs only while the studio is unclaimed (studios.unclaimed), and never when IMPORTS_DISABLED=true (the quick
// switch for a takedown request). It is polite: at most 3 pages at a time, with a user agent that says who we are. If the listing page can't be read, nothing is changed.

const STUDIO_SLUG = "vins-dance-co";
const SOURCE = "vins";
const UA = "cueD-listings/1.0 (+https://www.getcued.in; admin@getcued.in)";
const MAX_EVENTS = 30;
/** Posters the importer set come from here; anything else on a listing was put there by an admin and is kept. */
const WIX_PREFIX = "https://static.wixstatic.com/";
const CONCURRENCY = 3;
/** Stop reading pages after this long, leaving time to save (the route and /admin allow 60 s). */
const DEADLINE_MS = 35_000;

export type ImportResult = {
  ok: boolean;
  events: number;
  created: number;
  updated: number;
  hidden: number;
  notes: string[];
  error?: string;
};

async function get(url: string): Promise<string> {
  const res = await fetch(url, { headers: { "user-agent": UA, accept: "text/html" }, cache: "no-store", signal: AbortSignal.timeout(12_000) });
  if (!res.ok) throw new Error(`${url} answered ${res.status}`);
  return res.text();
}
const pause = (ms: number) => new Promise((r) => setTimeout(r, ms));

export async function importVins(now: number = Date.now()): Promise<ImportResult> {
  const result: ImportResult = { ok: false, events: 0, created: 0, updated: 0, hidden: 0, notes: [] };
  if (process.env.IMPORTS_DISABLED === "true") return { ...result, error: "Imports are switched off (IMPORTS_DISABLED)." };
  const db = getAdminSupabase();
  if (!db) return { ...result, error: "No database (SUPABASE_SERVICE_ROLE_KEY missing)." };

  const { data: studio, error: studioErr } = await db.from("studios").select("id, unclaimed").eq("slug", STUDIO_SLUG).maybeSingle();
  if (studioErr) return { ...result, error: `Couldn't read the studio (run migration 0030?): ${studioErr.message}` };
  if (!studio) return { ...result, error: `No studio with slug ${STUDIO_SLUG}.` };
  if (!studio.unclaimed) return { ...result, error: "Vins Dance Co has claimed its page, so the import is off." };

  const { data: run } = await db.from("import_runs").insert({ source: SOURCE }).select("id").maybeSingle();
  try {
    // 1. Read the listing and every event page on it.
    const slugs = eventLinks(await get(VINS_LISTING_URL)).slice(0, MAX_EVENTS);
    if (!slugs.length) throw new Error("No events found on the workshops page; nothing changed.");
    result.events = slugs.length;
    const sessions: VinsSession[] = [];
    const readOk = new Set<string>(); // event pages we could read (only their sessions can be hidden)
    // Wix pages are heavy (1-3 s each), so read a few at a time and stop before the function's time limit.
    // Pages not read this run are left as they are (never hidden) and get read next time.
    const deadline = Date.now() + DEADLINE_MS;
    const queue = [...slugs];
    const worker = async () => {
      for (let slug = queue.shift(); slug; slug = queue.shift()) {
        if (Date.now() > deadline) { result.notes.push(`${slug}: not read (out of time)`); continue; }
        try {
          const e = parseEventPage(await get(`${VINS_ORIGIN}/events/${slug}`), slug, now);
          readOk.add(slug);
          if (e.skipped) result.notes.push(`${slug}: ${e.skipped}`);
          sessions.push(...e.sessions.filter((s) => Date.parse(s.starts_at) > now));
        } catch (err) {
          result.notes.push(`${slug}: couldn't read (${(err as Error).message})`);
        }
        await pause(300);
      }
    };
    await Promise.all(Array.from({ length: CONCURRENCY }, worker));

    // 2. Add new sessions and update the ones we have. The artist name is only set when a listing is created, so an
    //    admin's correction (e.g. "Rudraxadib" → "Rudra x Adib") sticks. Listings an admin hid stay hidden.
    const { data: existing, error } = await db
      .from("workshops")
      .select("id, external_key, status, import_hidden, starts_at, poster_url")
      .eq("external_source", SOURCE);
    if (error) throw new Error(error.message);
    const byKey = new Map((existing ?? []).map((w) => [w.external_key as string, w]));
    const stamp = new Date(now).toISOString();
    for (const s of sessions) {
      const facts = { starts_at: s.starts_at, duration_minutes: s.duration_minutes, price_inr: s.price_inr, registration_url: s.url, source_url: s.url, imported_at: stamp };
      const have = byKey.get(s.key);
      if (have) {
        const back = have.import_hidden ? { status: "approved", import_hidden: false } : {};
        // The poster follows Vins's site, unless an admin has put a different one on the listing (not from Wix).
        const current = (have.poster_url as string | null) ?? null;
        const poster = s.poster_url && (!current || current.startsWith(WIX_PREFIX)) ? { poster_url: s.poster_url } : {};
        const { error: e } = await db.from("workshops").update({ ...facts, ...back, ...poster }).eq("id", have.id);
        if (e) result.notes.push(`${s.key}: ${e.message}`); else result.updated++;
      } else {
        const { error: e } = await db.from("workshops").insert({
          ...facts, studio_id: studio.id, title: s.song, song: s.song, choreographer_name: s.artist, poster_url: s.poster_url,
          status: "approved", is_sample: false, external_source: SOURCE, external_key: s.key,
        });
        if (e) result.notes.push(`${s.key}: ${e.message}`); else result.created++;
      }
    }

    // 3. Hide upcoming listings that are gone from Vins's site: their event left the listing, or its page was read
    //    and no longer has that session (sold out and closed, or cancelled). They come back if they reappear.
    const seen = new Set(sessions.map((s) => s.key));
    for (const w of existing ?? []) {
      const key = w.external_key as string;
      const slug = key.split(":")[1];
      const gone = !seen.has(key) && (!slugs.includes(slug) || readOk.has(slug));
      if (!gone || w.status !== "approved" || Date.parse(w.starts_at as string) <= now) continue;
      const { error: e } = await db.from("workshops").update({ status: "rejected", import_hidden: true }).eq("id", w.id);
      if (!e) result.hidden++;
    }
    result.ok = true;
  } catch (err) {
    result.error = (err as Error).message;
  }
  if (run?.id) {
    await db.from("import_runs").update({
      finished_at: new Date().toISOString(), ok: result.ok, events: result.events, created: result.created,
      updated: result.updated, hidden: result.hidden, notes: result.notes.slice(0, 60), error: result.error ?? null,
    }).eq("id", run.id);
  }
  return result;
}

/** The latest import runs, newest first, for /admin. Empty before migration 0030. */
export async function recentImportRuns(limit = 5) {
  const db = getAdminSupabase();
  if (!db) return [];
  const { data } = await db.from("import_runs").select("started_at, ok, events, created, updated, hidden, notes, error").order("started_at", { ascending: false }).limit(limit);
  return (data ?? []) as { started_at: string; ok: boolean | null; events: number; created: number; updated: number; hidden: number; notes: string[]; error: string | null }[];
}
