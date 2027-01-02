// Listings added by hand from a studio's Instagram posts and stories (a "pull"), for workshops a studio announces on
// Instagram before its own website. Pure: reads a pull, matches each class against what cueD already lists, and
// says what is new, already listed or different. lib/manual-listings-server.ts saves the new ones.
//
// A pull is JSON like this (the shape of the files AD sends; extra fields are ignored):
//   { "studios": [{ "name": "Vins Dance Co", "handle": "@vinsdanceco", "profile": "https://www.instagram.com/vinsdanceco/", "area": "…" }],
//     "workshops": [{ "date": "2027-01-10", "studio": "Vins Dance Co", "instructor": "Simran Jat", "area": "Bengaluru",
//                     "sessions": [{ "title": "Mere Wargi", "time": "12:00" }, { "title": "Buttons", "time": "18:00-20:00",
//                                    "price_inr": 950, "url": "https://…" }] }] }
// Nothing is guessed: no price unless the pull gives one, and no booking link but the studio's own (or its Instagram).

export type PullSession = {
  studio: string;
  handle: string | null;
  profile: string | null;
  area: string | null;
  artist: string;
  /** "TBA" when the pull doesn't name the song yet. */
  song: string;
  /** ISO, UTC. */
  starts_at: string;
  /** From an "18:00-20:00" range, else null (shown as 2 hours). */
  duration_minutes: number | null;
  price_inr: number | null;
  url: string | null;
};

export type HaveListing = { id: string; studio_slug: string; starts_at: string; song: string | null; choreographer_name: string };
export type HaveStudio = { slug: string; name: string; instagram: string | null };

export type PlanStatus = "new" | "listed" | "different" | "new_studio";
export type PlanRow = PullSession & { status: PlanStatus; studio_slug: string | null; note: string | null; match_id: string | null };

const s = (v: unknown) => (typeof v === "string" ? v.trim() : "");
/** Letters and digits only, lowercase: "Su Kare Chhe" → "sukarechhe". */
export const squash = (v: string) => v.toLowerCase().normalize("NFKD").replace(/[^a-z0-9]/g, "");
export const handleOf = (v: string | null | undefined) => {
  const h = s(v).replace(/^https?:\/\/(www\.)?instagram\.com\//i, "").replace(/^@/, "").split(/[/?#]/)[0].toLowerCase();
  return /^[a-z0-9._]{2,30}$/.test(h) ? h : null;
};

/** "2027-01-10" + "18:00" (India time) → ISO UTC, or null. */
export function istIso(date: string, time: string): string | null {
  const d = /^(\d{4})-(\d{2})-(\d{2})$/.exec(date);
  const t = /^(\d{1,2})[:.](\d{2})/.exec(time.trim());
  if (!d || !t || +t[1] > 23 || +t[2] > 59) return null;
  const ms = Date.UTC(+d[1], +d[2] - 1, +d[3], +t[1], +t[2]) - 330 * 60_000;
  return Number.isNaN(ms) ? null : new Date(ms).toISOString();
}

function minutesOf(time: string): number | null {
  const m = /^(\d{1,2})[:.](\d{2})\s*[-–to]+\s*(\d{1,2})[:.](\d{2})/.exec(time.trim());
  if (!m) return null;
  const mins = (+m[3] * 60 + +m[4]) - (+m[1] * 60 + +m[2]);
  return mins > 0 && mins <= 600 ? mins : null;
}

const TBA = /^(to be announced|tba|tbd|tbc|coming soon|)$/i;

/** Every class in a pull, one per song, with the problems found (a class without a date or time is skipped). */
export function readPull(raw: unknown): { sessions: PullSession[]; problems: string[] } {
  const problems: string[] = [];
  const o = (raw && typeof raw === "object" ? raw : {}) as Record<string, unknown>;
  const studios = Array.isArray(o.studios) ? (o.studios as Record<string, unknown>[]) : [];
  const info = (name: string) => {
    const k = squash(name);
    return studios.find((x) => { const n = squash(s(x.name)); return n && (n.startsWith(k) || k.startsWith(n)); });
  };
  const sessions: PullSession[] = [];
  for (const w of Array.isArray(o.workshops) ? (o.workshops as Record<string, unknown>[]) : []) {
    const studio = s(w.studio), artist = s(w.instructor ?? w.artist), date = s(w.date);
    const st = info(studio);
    for (const c of Array.isArray(w.sessions) ? (w.sessions as Record<string, unknown>[]) : []) {
      const time = s(c.time), title = s(c.title ?? c.song);
      const at = istIso(date, time);
      if (!studio || !artist || !at) { problems.push(`Skipped ${studio || "?"} · ${artist || "?"} · ${title || "?"}: no studio, artist, date or time`); continue; }
      const price = typeof c.price_inr === "number" && c.price_inr >= 0 ? Math.round(c.price_inr) : null;
      const url = /^https:\/\//.test(s(c.url)) ? s(c.url) : null;
      sessions.push({
        studio, artist, song: TBA.test(title) ? "TBA" : title, starts_at: at, duration_minutes: minutesOf(time), price_inr: price, url,
        handle: handleOf(s(st?.handle) || s(w.handle)), profile: /^https:\/\//.test(s(st?.profile)) ? s(st!.profile) : null,
        area: s(w.area ?? st?.area) || null,
      });
    }
  }
  if (!sessions.length && !problems.length) problems.push("No workshops found. Expected a JSON object with a workshops list.");
  return { sessions, problems };
}

/** The cueD studio a pull's studio name or Instagram handle means, or null (a studio not on cueD yet). */
export function findStudio(p: Pick<PullSession, "studio" | "handle">, studios: HaveStudio[]): HaveStudio | null {
  if (p.handle) { const byHandle = studios.find((x) => handleOf(x.instagram) === p.handle); if (byHandle) return byHandle; }
  const k = squash(p.studio);
  const first = squash(p.studio.split(/[\s-–]/)[0] ?? "");
  return studios.find((x) => { const n = squash(x.name); return n === k || (n.length >= 3 && (k.startsWith(n) || n.startsWith(k))); })
    ?? studios.find((x) => first.length >= 3 && squash(x.name.split(/[\s-–]/)[0] ?? "") === first)
    ?? null;
}

function edits(a: string, b: string): number {
  const d = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    let prev = d[0]; d[0] = i;
    for (let j = 1; j <= b.length; j++) { const t = d[j]; d[j] = Math.min(d[j] + 1, d[j - 1] + 1, prev + (a[i - 1] === b[j - 1] ? 0 : 1)); prev = t; }
  }
  return d[b.length];
}

/** Whether two song names are the same song ("Su Kare Chhe" ~ "Su Kar Che", "Manwa Laage" ~ "Manwa Lage"). */
export function sameSong(a: string, b: string): boolean {
  const x = squash(a), y = squash(b);
  if (!x || !y) return false;
  if (x === y || (Math.min(x.length, y.length) >= 5 && (x.includes(y) || y.includes(x)))) return true;
  return edits(x, y) <= Math.floor(Math.max(x.length, y.length) * 0.25);
}
/** A listing can be two songs in one ("Su Kar Che & Hey Mama"). */
const songsOf = (song: string | null) => (song ?? "").split(/\s*(?:&|\+|\/|,|\bx\b|\band\b)\s*/i).filter(Boolean);
const istDay = (iso: string) => new Date(Date.parse(iso) + 330 * 60_000).toISOString().slice(0, 10);
const hhmm = (iso: string) => new Date(Date.parse(iso) + 330 * 60_000).toISOString().slice(11, 16);

/** What to do with each class in a pull, given cueD's studios and upcoming listings. */
export function planPull(sessions: PullSession[], studios: HaveStudio[], have: HaveListing[]): PlanRow[] {
  return sessions.map((p) => {
    const st = findStudio(p, studios);
    if (!st) return { ...p, status: "new_studio", studio_slug: null, note: `${p.studio} isn't on cueD yet: it will be added as an unclaimed studio`, match_id: null };
    const day = have.filter((h) => h.studio_slug === st.slug && istDay(h.starts_at) === istDay(p.starts_at));
    const bySong = day.filter((h) => songsOf(h.song).some((x) => sameSong(x, p.song)) || sameSong(h.song ?? "", p.song));
    const same = (h: HaveListing) => Date.parse(h.starts_at) === Date.parse(p.starts_at);
    const exact = bySong.find(same);
    const base = { ...p, studio_slug: st.slug };
    if (exact) return { ...base, status: "listed", note: songsOf(exact.song).length > 1 ? `Listed as "${exact.song}"` : null, match_id: exact.id };
    if (bySong.length) {
      const h = bySong[0];
      const combined = songsOf(h.song).length > 1 ? ` as part of "${h.song}"` : "";
      return { ...base, status: "different", note: `Listed${combined} at ${hhmm(h.starts_at)}, not ${hhmm(p.starts_at)}`, match_id: h.id };
    }
    if (p.song === "TBA") {
      const slot = day.find(same);
      if (slot) return { ...base, status: "listed", note: `Listed as "${slot.song}"`, match_id: slot.id };
    }
    return { ...base, status: "new", note: null, match_id: null };
  });
}

/** The slug for a new studio: "Chapter One - The Movement Studio" → "chapter-one". */
export function studioSlug(name: string): string {
  const main = name.split(/\s+[-–|]\s+/)[0] ?? name;
  return main.toLowerCase().normalize("NFKD").replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 40) || "studio";
}

/** The stable key of a hand-added listing, so the same pull sent twice adds nothing twice. */
export const manualKey = (slug: string, p: Pick<PullSession, "starts_at" | "song">) => `manual:${slug}:${p.starts_at.slice(0, 16)}:${squash(p.song).slice(0, 40)}`;

/** Where a hand-added listing's Book button goes: the pull's booking link, else the studio's Instagram. */
export const bookingUrlOf = (p: Pick<PullSession, "url" | "profile" | "handle">, studioInstagram: string | null) =>
  p.url ?? p.profile ?? (p.handle ? `https://www.instagram.com/${p.handle}/` : studioInstagram ? `https://www.instagram.com/${handleOf(studioInstagram)}/` : null);
