import "server-only";
import { getAdminSupabase } from "./admin";
import { VINS_LISTING_URL, VINS_ORIGIN, eventLinks, parseEventPage, type ImportSession } from "./import-vins";
import { DANCEINN_LISTING_URL, matchPrice, parseDanceInnPage, priceItems } from "./import-danceinn";
import { RTRIBE_API_URL, parseRtribe } from "./import-rtribe";
import { GOODMOVE_API_URL, goodMoveList, parseGoodMove } from "./import-goodmove";
import { MANIFEST_API_URL, manifestList, parseManifest } from "./import-manifest";
import { DNA_DETAIL_URL, DNA_LIST_URL, isDnaList, parseDnaEvent, parseDnaList } from "./import-dna";
import { parseVideo } from "./video";
import { IMPORTED_POSTER, posterChange } from "./import-poster";
import { postersReady, savePoster, savedCopies } from "./poster-store";
import { sameSong } from "./manual-listings";

// The daily imports of workshops from studios that haven't joined cueD (Vercel cron → app/api/cron/import-*, or the
// "Run … import now" buttons in /admin): Vins Dance Co (vinsdanceco.com), Dance Inn Bangalore (danceinn.studio),
// Rtribe (rtribednw.in), DNA (its YoActiv event list), Good Move Studios (goodmovestudios.in)
// and Manifest by TMN (manifest.twinmenot.com).
// Each runs only while its studio is unclaimed (studios.unclaimed), and never when IMPORTS_DISABLED=true (the quick
// switch for a takedown request). They are polite: at most 3 pages at a time, with a user agent that says who we are.
// If a studio's listing page can't be read, nothing is changed.

const UA = "cueD-listings/1.0 (+https://www.getcued.in; admin@getcued.in)";
const CONCURRENCY = 3;
/** Stop reading pages after this long, leaving time to save (the routes and /admin allow 60 s). */
const DEADLINE_MS = 35_000;
/** New posters saved to the studio's folder per run (lib/poster-store.ts), and the time they get; the rest wait a day. */
const POSTERS_PER_RUN = 15;
const POSTER_DEADLINE_MS = 12_000;

export type ImportResult = {
  ok: boolean;
  events: number;
  created: number;
  updated: number;
  hidden: number;
  notes: string[];
  error?: string;
};

/** What one read of a studio's site found. */
type Read = {
  /** Pages or artist blocks found (shown as "Events" in /admin). */
  events: number;
  sessions: ImportSession[];
  notes: string[];
  /** Whether an upcoming listing missing from this read may be hidden (its page was read and it's gone). */
  mayHide: (key: string) => boolean;
};

type Source = { source: string; studioSlug: string; name: string; read: (now: number) => Promise<Read> };

async function get(url: string, accept = "text/html"): Promise<string> {
  const res = await fetch(url, { headers: { "user-agent": UA, accept }, cache: "no-store", signal: AbortSignal.timeout(12_000) });
  if (!res.ok) throw new Error(`${url} answered ${res.status}`);
  return res.text();
}
async function post(url: string, form: Record<string, string>): Promise<string> {
  const res = await fetch(url, {
    method: "POST",
    headers: { "user-agent": UA, accept: "application/json", "content-type": "application/x-www-form-urlencoded; charset=UTF-8" },
    body: new URLSearchParams(form).toString(),
    cache: "no-store",
    signal: AbortSignal.timeout(12_000),
  });
  if (!res.ok) throw new Error(`${url} answered ${res.status}`);
  return res.text();
}
const pause = (ms: number) => new Promise((r) => setTimeout(r, ms));

/** Runs `work` over `items`, a few at a time, skipping what's left once the deadline passes. */
async function pool<T>(items: T[], work: (item: T) => Promise<void>, late: (item: T) => void, ms = DEADLINE_MS) {
  const deadline = Date.now() + ms;
  const queue = [...items];
  const worker = async () => {
    for (let it = queue.shift(); it !== undefined; it = queue.shift()) {
      if (Date.now() > deadline) { late(it); continue; }
      await work(it);
      await pause(300);
    }
  };
  await Promise.all(Array.from({ length: CONCURRENCY }, worker));
}

// ---------------------------------------------------------------------------------------------------------------
// Vins Dance Co: a listing page of events, one page per event (lib/import-vins.ts).
// ---------------------------------------------------------------------------------------------------------------
const VINS: Source = {
  source: "vins",
  studioSlug: "vins-dance-co",
  name: "Vins Dance Co",
  async read(now) {
    const slugs = eventLinks(await get(VINS_LISTING_URL)).slice(0, 30);
    if (!slugs.length) throw new Error("No events found on the workshops page; nothing changed.");
    const sessions: ImportSession[] = [];
    const notes: string[] = [];
    const readOk = new Set<string>(); // event pages we could read (only their sessions can be hidden)
    // Wix pages are heavy (1-3 s each). Pages not read this run are left as they are and get read next time.
    await pool(slugs, async (slug) => {
      try {
        const e = parseEventPage(await get(`${VINS_ORIGIN}/events/${slug}`), slug, now);
        readOk.add(slug);
        if (e.skipped) notes.push(`${slug}: ${e.skipped}`);
        sessions.push(...e.sessions);
      } catch (err) {
        notes.push(`${slug}: couldn't read (${(err as Error).message})`);
      }
    }, (slug) => notes.push(`${slug}: not read (out of time)`));
    return {
      events: slugs.length,
      sessions,
      notes,
      mayHide: (key) => { const slug = key.split(":")[1]; return !slugs.includes(slug) || readOk.has(slug); },
    };
  },
};

// ---------------------------------------------------------------------------------------------------------------
// Dance Inn Bangalore: one page of artists and classes; prices from each artist's Razorpay page (lib/import-danceinn.ts).
// ---------------------------------------------------------------------------------------------------------------
const DANCE_INN: Source = {
  source: "danceinn",
  studioSlug: "dance-inn",
  name: "Dance Inn",
  async read(now) {
    const artists = parseDanceInnPage(await get(DANCEINN_LISTING_URL), now);
    if (!artists.length) throw new Error("No workshops found on the Bangalore page; nothing changed.");
    const notes: string[] = [];
    const sessions = artists.flatMap((a) => a.sessions);
    // Prices: one payment page per artist (only for artists with classes still to come).
    const pages = [...new Set(artists.filter((a) => a.book_url && a.sessions.some((s) => Date.parse(s.starts_at) > now)).map((a) => a.book_url!))];
    const prices = new Map<string, { name: string; price_inr: number }[]>();
    await pool(pages, async (url) => {
      try { prices.set(url, priceItems(await get(url))); } catch (err) { notes.push(`price: couldn't read ${url} (${(err as Error).message})`); }
    }, (url) => notes.push(`price: ${url} not read (out of time)`));
    for (const s of sessions) {
      const items = prices.get(s.url);
      if (items) s.price_inr = matchPrice(s.song, items);
      if (items && s.price_inr == null && Date.parse(s.starts_at) > now) notes.push(`${s.artist} · ${s.song}: price not clear, shown as TBA`);
    }
    for (const a of artists) if (!a.book_url) notes.push(`${a.name}: no booking link on the page`);
    // The whole schedule is one page, so a class missing from it is gone.
    return { events: artists.length, sessions, notes, mayHide: () => true };
  },
};

// ---------------------------------------------------------------------------------------------------------------
// Rtribe: the JSON list its own site draws its workshop cards from (lib/import-rtribe.ts).
// ---------------------------------------------------------------------------------------------------------------
const RTRIBE: Source = {
  source: "rtribe",
  studioSlug: "rtribe",
  name: "Rtribe",
  async read() {
    let list: unknown;
    try { list = JSON.parse(await get(RTRIBE_API_URL, "application/json")); } catch (err) { throw new Error(`Couldn't read the workshop list: ${(err as Error).message}`); }
    if (!Array.isArray(list)) throw new Error("The workshop list wasn't a list; nothing changed.");
    const sessions = parseRtribe(list);
    const notes = list.length > sessions.length ? [`${list.length - sessions.length} item(s) skipped (not published, or no date/time)`] : [];
    // The list is every published workshop, so one missing from it is gone.
    return { events: list.length, sessions, notes, mayHide: () => true };
  },
};

// ---------------------------------------------------------------------------------------------------------------
// DNA: its YoActiv event list, then each event's classes from YoActiv's event-details service (lib/import-dna.ts).
// ---------------------------------------------------------------------------------------------------------------
const DNA: Source = {
  source: "dna",
  studioSlug: "dna",
  name: "DNA",
  async read() {
    const html = await get(DNA_LIST_URL);
    if (!isDnaList(html)) throw new Error("The YoActiv event list didn't load; nothing changed.");
    const events = parseDnaList(html).slice(0, 20);
    const sessions: ImportSession[] = [];
    const notes: string[] = [];
    const readOk = new Set<string>();
    await pool(events, async (ev) => {
      try {
        const found = parseDnaEvent(JSON.parse(await post(DNA_DETAIL_URL, { evnid: ev.id })), ev);
        readOk.add(ev.id);
        if (!found.length) notes.push(`${ev.name}: no classes with a date and time`);
        for (const s of found) if (s.price_inr == null) notes.push(`${ev.name} · ${s.song}: price not clear, shown as TBA`);
        sessions.push(...found);
      } catch (err) {
        notes.push(`${ev.name}: couldn't read (${(err as Error).message})`);
      }
    }, (ev) => notes.push(`${ev.name}: not read (out of time)`));
    const listed = new Set(events.map((e) => e.id));
    return {
      events: events.length,
      sessions,
      notes,
      // A class can be hidden if its event is gone from the list, or its event was read and the class isn't in it.
      mayHide: (key) => { const id = key.split(":")[1]; return !listed.has(id) || readOk.has(id); },
    };
  },
};

// ---------------------------------------------------------------------------------------------------------------
// Good Move Studios: the JSON list its own site draws its workshop cards from (lib/import-goodmove.ts).
// ---------------------------------------------------------------------------------------------------------------
const GOOD_MOVE: Source = {
  source: "goodmove",
  studioSlug: "good-move",
  name: "Good Move Studios",
  async read() {
    let list: ReturnType<typeof goodMoveList>;
    try { list = goodMoveList(JSON.parse(await get(GOODMOVE_API_URL, "application/json"))); } catch (err) { throw new Error(`Couldn't read the workshop list: ${(err as Error).message}`); }
    if (!list) throw new Error("The workshop list wasn't a list; nothing changed.");
    const sessions = parseGoodMove(list);
    const notes = list.length > sessions.length ? [`${list.length - sessions.length} item(s) skipped (closed, not a workshop, or no date)`] : [];
    for (const s of sessions) if (s.artist === "Good Move") notes.push(`${s.song}: artist not named in the description, shown as Good Move`);
    // The list is every open workshop, so one missing from it is gone.
    return { events: list.length, sessions, notes, mayHide: () => true };
  },
};

// ---------------------------------------------------------------------------------------------------------------
// Manifest by TMN: the JSON list its own site draws its workshop cards from (lib/import-manifest.ts).
// ---------------------------------------------------------------------------------------------------------------
const MANIFEST: Source = {
  source: "manifest",
  studioSlug: "manifest",
  name: "Manifest by TMN",
  async read() {
    let list: ReturnType<typeof manifestList>;
    try { list = manifestList(JSON.parse(await get(MANIFEST_API_URL, "application/json"))); } catch (err) { throw new Error(`Couldn't read the workshop list: ${(err as Error).message}`); }
    if (!list) throw new Error("The workshop list wasn't a list; nothing changed.");
    const sessions = parseManifest(list);
    if (list.length && !sessions.length) throw new Error("The workshop list had no classes we could read; nothing changed.");
    // The list is every active workshop, so a class missing from it is gone.
    return { events: list.length, sessions, notes: [], mayHide: () => true };
  },
};

/** Reads one studio's site and brings its imported listings in line with it. */
async function runImport(src: Source, now: number): Promise<ImportResult> {
  const result: ImportResult = { ok: false, events: 0, created: 0, updated: 0, hidden: 0, notes: [] };
  if (process.env.IMPORTS_DISABLED === "true") return { ...result, error: "Imports are switched off (IMPORTS_DISABLED)." };
  const db = getAdminSupabase();
  if (!db) return { ...result, error: "No database (SUPABASE_SERVICE_ROLE_KEY missing)." };

  const { data: studio, error: studioErr } = await db.from("studios").select("id, unclaimed").eq("slug", src.studioSlug).maybeSingle();
  if (studioErr) return { ...result, error: `Couldn't read the studio (run migration 0030?): ${studioErr.message}` };
  if (!studio) return { ...result, error: `No studio with slug ${src.studioSlug}.` };
  if (!studio.unclaimed) return { ...result, error: `${src.name} isn't marked unclaimed (it has claimed its page, or its migration hasn't run), so the import is off.` };

  const { data: run } = await db.from("import_runs").insert({ source: src.source }).select("id").maybeSingle();
  try {
    // 1. Read the studio's site.
    const read = await src.read(now);
    result.events = read.events;
    result.notes.push(...read.notes);
    const sessions = read.sessions.filter((s) => Date.parse(s.starts_at) > now);

    // 2. Add new sessions and update the ones we have. The artist name is only set when a listing is created, so an
    //    admin's correction sticks; so is the song, except that a "TBA" song is filled in once the studio names it.
    //    Listings an admin hid stay hidden.
    const track = await postersReady(db); // migration 0039: posters are saved to the studio's folder
    const { data: existing, error } = await db
      .from("workshops")
      .select(`id, external_key, status, import_hidden, starts_at, poster_url, song, seats_filled, choreographer_name, poster_focus_for${track ? ", imported_poster_url" : ""}`)
      .eq("external_source", src.source);
    if (error) throw new Error(error.message);
    type Have = { id: string; external_key: string; status: string; import_hidden: boolean; starts_at: string; poster_url: string | null; song: string | null; seats_filled: number | null; choreographer_name: string; poster_focus_for: string | null; imported_poster_url?: string | null };
    const rows = (existing ?? []) as unknown as Have[];
    const byKey = new Map(rows.map((w) => [w.external_key, w]));

    // 2a. Keep a copy of each poster in the studio's own folder: soonest workshops first, then older listings still
    //     pointing at the studio's site. A poster already saved isn't downloaded again; one that can't be saved
    //     stays a link to the studio's site for now and is tried again next run.
    const copies = new Map<string, string>(); // studio-site URL -> our copy
    if (track) {
      const wanted = new Map<string, string>(); // studio-site URL -> label
      for (const s of [...sessions].sort((a, b) => a.starts_at.localeCompare(b.starts_at))) {
        if (s.poster_url?.startsWith("https://") && !wanted.has(s.poster_url)) wanted.set(s.poster_url, `${s.artist} · ${s.song}`);
      }
      for (const w of rows) if (w.poster_url && IMPORTED_POSTER.test(w.poster_url) && !wanted.has(w.poster_url)) wanted.set(w.poster_url, `${w.choreographer_name} · ${w.song ?? ""}`);
      for (const [from, to] of await savedCopies(db, studio.id, [...wanted.keys()])) copies.set(from, to);
      const missing = [...wanted.keys()].filter((u) => !copies.has(u));
      let saved = 0;
      await pool(missing.slice(0, POSTERS_PER_RUN), async (u) => {
        try { copies.set(u, await savePoster(db, studio.id, u, wanted.get(u) ?? null)); saved++; } catch (err) { result.notes.push(`poster: couldn't save ${u} (${(err as Error).message})`); }
      }, () => undefined, POSTER_DEADLINE_MS);
      if (saved) result.notes.push(`${saved} poster(s) saved to ${src.name}'s folder`);
      if (missing.length - saved > 0) result.notes.push(`${missing.length - saved} poster(s) still to save (next run)`);
    }
    const posterFor = (u: string | null | undefined) => (u ? copies.get(u) ?? u : null);
    const stamp = new Date(now).toISOString();
    // Price tiers (migration 0044) go in only when the site gave them, and stop for this run if the column is missing.
    let tiersColumn = true;
    const missingTiers = (e: { message?: string } | null) => !!e && tiersColumn && /price_tiers/.test(e.message ?? "") && !(tiersColumn = false);
    // Classes added by hand from the studio's Instagram (lib/manual-listings.ts) before its site had them: when the site
    // lists the same song on the same day, this import takes that listing over instead of adding a second one.
    const { data: manualRows } = await db.from("workshops").select("id, starts_at, song")
      .eq("studio_id", studio.id).eq("external_source", "manual").gt("starts_at", new Date(now).toISOString());
    const manual = (manualRows ?? []) as { id: string; starts_at: string; song: string | null }[];
    const istDay = (iso: string) => new Date(Date.parse(iso) + 330 * 60_000).toISOString().slice(0, 10);
    const takeOver = (x: ImportSession) => {
      const i = manual.findIndex((m) => istDay(m.starts_at) === istDay(x.starts_at)
        && (sameSong(m.song ?? "", x.song) || (m.song === "TBA" && m.starts_at === x.starts_at)));
      return i < 0 ? null : manual.splice(i, 1)[0];
    };
    for (const s of sessions) {
      const tiers = s.price_tiers !== undefined && tiersColumn ? { price_tiers: s.price_tiers } : {};
      const facts = { starts_at: s.starts_at, duration_minutes: s.duration_minutes, price_inr: s.price_inr, registration_url: s.url, source_url: s.url, imported_at: stamp };
      // Spots, when the studio's site gives them. Filled spots never go down here: cueD bookings add to them too.
      const spots = s.capacity !== undefined ? { capacity: s.capacity } : {};
      const have = byKey.get(s.key);
      let m: { id: string; starts_at: string; song: string | null } | null = null;
      if (have) {
        const filled = s.seats_filled !== undefined && s.seats_filled > ((have.seats_filled as number | null) ?? 0) ? { seats_filled: s.seats_filled } : {};
        const back = have.import_hidden ? { status: "approved", import_hidden: false } : {};
        // The poster follows the studio's site, unless an admin or the studio has put a different one on the listing.
        const poster = posterChange(have, posterFor(s.poster_url), s.poster_url ?? null, track);
        const named = have.song === "TBA" && s.song !== "TBA" ? { song: s.song, title: s.song } : {};
        const change = { ...facts, ...spots, ...filled, ...back, ...poster, ...named };
        let { error: e } = await db.from("workshops").update({ ...change, ...tiers }).eq("id", have.id);
        if (missingTiers(e) && "price_tiers" in tiers) ({ error: e } = await db.from("workshops").update(change).eq("id", have.id));
        if (e) result.notes.push(`${s.key}: ${e.message}`); else result.updated++;
      } else if ((m = takeOver(s))) {
        const change = { ...facts, ...spots, ...(s.seats_filled ? { seats_filled: s.seats_filled } : {}), external_source: src.source, external_key: s.key,
          ...(m.song === "TBA" && s.song !== "TBA" ? { song: s.song, title: s.song } : {}),
          ...(s.poster_url ? { poster_url: posterFor(s.poster_url) } : {}) };
        let { error: e } = await db.from("workshops").update({ ...change, ...tiers }).eq("id", m.id);
        if (missingTiers(e) && "price_tiers" in tiers) ({ error: e } = await db.from("workshops").update(change).eq("id", m.id));
        if (e) result.notes.push(`${s.key}: ${e.message}`); else { result.updated++; result.notes.push(`${s.artist} · ${s.song}: took over the listing added from Instagram`); }
      } else {
        const video = s.video_url ? parseVideo(s.video_url) : null;
        const row: Record<string, unknown> = {
          ...facts, ...spots, ...(s.seats_filled ? { seats_filled: s.seats_filled } : {}),
          ...(s.artist_instagram ? { artist_instagram: s.artist_instagram } : {}),
          ...(video ? { video_url: s.video_url, video_kind: video.kind } : {}),
          studio_id: studio.id, title: s.song, song: s.song, choreographer_name: s.artist, poster_url: posterFor(s.poster_url),
          ...(track && s.poster_url ? { imported_poster_url: posterFor(s.poster_url) } : {}),
          status: "approved", is_sample: false, external_source: src.source, external_key: s.key,
        };
        let { error: e } = await db.from("workshops").insert({ ...row, ...tiers });
        if (missingTiers(e) && "price_tiers" in tiers) ({ error: e } = await db.from("workshops").insert(row));
        if (e) result.notes.push(`${s.key}: ${e.message}`); else result.created++;
      }
    }

    // 3. Hide upcoming listings that are gone from the studio's site (sold out and closed, moved or cancelled).
    //    They come back if they reappear.
    const seen = new Set(sessions.map((s) => s.key));
    // Listings not on the site any more (past ones too) swap a studio-site poster for its saved copy, so it lasts.
    let kept = 0;
    for (const w of rows) {
      if (seen.has(w.external_key) || !w.poster_url || !copies.has(w.poster_url)) continue;
      const change = posterChange(w, copies.get(w.poster_url)!, w.poster_url, track);
      if (Object.keys(change).length && !(await db.from("workshops").update(change).eq("id", w.id)).error) kept++;
    }
    if (kept) result.notes.push(`${kept} older listing(s) now use the saved poster`);
    for (const w of rows) {
      const key = w.external_key;
      if (seen.has(key) || !read.mayHide(key) || w.status !== "approved" || Date.parse(w.starts_at as string) <= now) continue;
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

export const importVins = (now: number = Date.now()) => runImport(VINS, now);
export const importDanceInn = (now: number = Date.now()) => runImport(DANCE_INN, now);
export const importRtribe = (now: number = Date.now()) => runImport(RTRIBE, now);
export const importDna = (now: number = Date.now()) => runImport(DNA, now);
export const importGoodMove = (now: number = Date.now()) => runImport(GOOD_MOVE, now);
export const importManifest = (now: number = Date.now()) => runImport(MANIFEST, now);

/** The latest import runs (all studios), newest first, for /admin. Empty before migration 0030. */
export async function recentImportRuns(limit = 8) {
  const db = getAdminSupabase();
  if (!db) return [];
  const { data } = await db.from("import_runs").select("source, started_at, ok, events, created, updated, hidden, notes, error").order("started_at", { ascending: false }).limit(limit);
  return (data ?? []) as { source: string; started_at: string; ok: boolean | null; events: number; created: number; updated: number; hidden: number; notes: string[]; error: string | null }[];
}
