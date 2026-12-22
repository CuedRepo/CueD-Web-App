// Artist pages (/artists, /artists/<slug>): one page per artist name across every studio's workshops, imported
// listings included. Pure, so it's safe to unit test. An artist is known by their name (lib/artist-photos.ts nameKey),
// not only the artist directory, because imported listings carry a name and no directory link.

import { ARTIST_PHOTO_NAMES, nameKey } from "./artist-photos";
import { allArtists } from "./collab";
import { parseVideo, type ParsedVideo } from "./video";

/** "Raghav Nevatia" → "raghav-nevatia". Letters of any script are kept; everything else becomes one dash. */
export function artistSlug(name: string): string {
  return nameKey(name).normalize("NFKD").replace(/[\u0300-\u036f]/g, "").replace(/[^\p{L}\p{N}]+/gu, "-").replace(/^-+|-+$/g, "").slice(0, 80);
}

/** A slug from a URL, or null when it can't be one. */
export function cleanSlug(raw: unknown): string | null {
  let s = "";
  try { s = typeof raw === "string" ? decodeURIComponent(raw).toLowerCase() : ""; } catch { return null; } // bad %-escape
  return /^[\p{L}\p{N}]+(-[\p{L}\p{N}]+){0,12}$/u.test(s) && s.length <= 80 ? s : null;
}

/** The ilike pattern that finds the name in SQL ("raghav-nevatia" → "%raghav%nevatia%"); exact matching runs after. */
export const slugPattern = (slug: string) => `%${slug.split("-").join("%")}%`;

type ArtistWorkshop = {
  id: string;
  choreographer_name: string;
  collab_name?: string | null;
  starts_at: string;
  artist_photo_url?: string | null;
  artist_instagram?: string | null;
  collab_instagram?: string | null;
  video_url?: string | null;
  song?: string | null;
  studio: { slug: string; name: string };
};

/** Whether this artist teaches the workshop (as the main artist or the collab). */
export const teaches = (w: ArtistWorkshop, slug: string) => allArtists(w).some((n) => artistSlug(n) === slug);

const DAY = new Intl.DateTimeFormat("en-IN", { weekday: "short", day: "numeric", month: "short", timeZone: "Asia/Kolkata" });

export type ArtistChip = { slug: string; name: string; photo: string | null; next: string; studio: string; count: number };

/**
 * The home page's Artists row: everyone teaching an upcoming workshop, the soonest first, with a face when there is
 * one (the main artist's photo; a collab artist has none on the card). `workshops` are the listed ones, soonest first.
 */
export function artistRow(workshops: ArtistWorkshop[], now: number, limit = 24): ArtistChip[] {
  const out = new Map<string, ArtistChip>();
  for (const w of [...workshops].sort((a, b) => Date.parse(a.starts_at) - Date.parse(b.starts_at))) {
    if (Date.parse(w.starts_at) < now - 3 * 3600_000) continue;
    for (const name of allArtists(w)) {
      const slug = artistSlug(name);
      if (!slug) continue;
      const photo = name === w.choreographer_name ? w.artist_photo_url ?? null : null;
      const have = out.get(slug);
      if (have) { have.count++; if (!have.photo && photo) have.photo = photo; continue; }
      out.set(slug, { slug, name, photo, next: DAY.format(new Date(w.starts_at)), studio: w.studio.name, count: 1 });
    }
  }
  return [...out.values()].slice(0, limit);
}

export type Choreo = { url: string; video: ParsedVideo; song: string | null; studio: string };

/** The artist's choreo videos from their workshops (YouTube and Instagram links, uploaded clips), newest first, once each. */
export function choreos(workshops: ArtistWorkshop[], limit = 9): Choreo[] {
  const seen = new Set<string>();
  const out: Choreo[] = [];
  for (const w of [...workshops].sort((a, b) => Date.parse(b.starts_at) - Date.parse(a.starts_at))) {
    const video = w.video_url ? parseVideo(w.video_url) : null;
    if (!video || seen.has(video.src)) continue;
    seen.add(video.src);
    out.push({ url: video.src, video, song: w.song ?? null, studio: w.studio.name });
    if (out.length >= limit) break;
  }
  return out;
}

/** The artist's name as most of their workshops spell it, their Instagram handle and a face, from the workshops. */
export function artistFacts(workshops: ArtistWorkshop[], slug: string): { name: string; instagram: string | null; photo: string | null; studios: string[] } | null {
  const names = new Map<string, number>();
  let instagram: string | null = null, photo: string | null = null;
  const studios = new Set<string>();
  for (const w of workshops) {
    const main = artistSlug(w.choreographer_name) === slug;
    const name = main ? w.choreographer_name : w.collab_name && artistSlug(w.collab_name) === slug ? w.collab_name : null;
    if (!name) continue;
    names.set(name.trim(), (names.get(name.trim()) ?? 0) + 1);
    instagram ??= (main ? w.artist_instagram : w.collab_instagram) ?? null;
    if (main) photo ??= w.artist_photo_url ?? null;
    studios.add(w.studio.name);
  }
  if (!names.size) return null;
  const name = [...names.entries()].sort((a, b) => b[1] - a[1])[0][0];
  return { name, instagram, photo, studios: [...studios] };
}

/** An artist listed in the directory (or another source), for the full artist list. */
export type KnownArtist = { name: string; photo?: string | null; studio?: string | null };

/**
 * Test and placeholder names that must never show to dancers: "Test Artist A", "QA Bot", "cueD Test", and the seed
 * file's "Aarav S."-style placeholders (a first name and one initial).
 */
export function isPlaceholderArtist(name: string): boolean {
  const n = name.trim();
  return /\b(test|testing|qa|demo|dummy|sample|placeholder)\b/i.test(n) || /^\p{L}+ \p{Lu}\.$/u.test(n);
}

const ALIAS = new Map(Object.entries(ARTIST_PHOTO_NAMES).flatMap(([slug, names]) => names.map((n) => [nameKey(n), slug] as const)));

/**
 * One key per person for spotting duplicates: the photo library's group for known spellings ("Noel Alexander" and
 * "Alexander Noel"), else the name's letters with doubled letters merged and in sorted order, so "Simran Jatt",
 * "Enette D'Souza"/"Dsouza" and "Sequeira"/"Sequeria" each come out once.
 */
export function personKey(name: string): string {
  const alias = ALIAS.get(nameKey(name));
  if (alias) return `lib:${alias}`;
  const letters = nameKey(name).normalize("NFKD").replace(/[^\p{L}\p{N}]/gu, "").replace(/(.)\1+/gu, "$1");
  return [...letters].sort().join("");
}

/**
 * The Artists page: those teaching an upcoming workshop (soonest first), and the other artists listed on cueD
 * (A to Z), each person once and never a test name. A person teaching soon isn't repeated in the second list.
 */
export function artistSections(upcoming: ArtistChip[], listed: KnownArtist[]): { teaching: ArtistChip[]; listed: ArtistChip[] } {
  const seen = new Map<string, ArtistChip>();
  const teaching: ArtistChip[] = [];
  for (const a of upcoming) {
    if (isPlaceholderArtist(a.name)) continue;
    const k = personKey(a.name);
    const have = seen.get(k);
    if (have) { have.count += a.count; if (!have.photo && a.photo) have.photo = a.photo; continue; }
    const chip = { ...a };
    seen.set(k, chip);
    teaching.push(chip);
  }
  const rest: ArtistChip[] = [];
  for (const o of listed) {
    const name = o.name.trim().replace(/\s+/g, " ");
    const slug = artistSlug(name);
    if (!slug || isPlaceholderArtist(name)) continue;
    const k = personKey(name);
    const have = seen.get(k);
    if (have) { if (!have.photo && o.photo) have.photo = o.photo; continue; }
    const chip = { slug, name, photo: o.photo ?? null, next: "", studio: o.studio ?? "", count: 0 };
    seen.set(k, chip);
    rest.push(chip);
  }
  return { teaching, listed: rest.sort((a, b) => a.name.localeCompare(b.name)) };
}

/**
 * Looks up an artist's photo in the artist photo database (artist_photos rows) by name, loosely, so a photo saved
 * under a slightly different name still shows (AD, 22 Dec): the exact name, then the same person by personKey
 * ("Enette Dsouza" for "Enette D'Souza"), then a one-word name that is the first word of exactly one saved name
 * ("Jordan" finds "Jordan Yashaswi"), or the other way round ("Cherry Boi" finds "Cherry").
 */
export function photoFinder(rows: { name_key: string; photo_url: string }[]): (name: string | null | undefined) => string | null {
  const exact = new Map<string, string>();
  const person = new Map<string, string>();
  const first = new Map<string, string[]>();
  for (const r of rows) {
    if (!r.photo_url) continue;
    const k = nameKey(r.name_key);
    exact.set(k, r.photo_url);
    person.set(personKey(k), r.photo_url);
    const w = k.split(" ")[0];
    if (w) first.set(w, [...(first.get(w) ?? []), r.photo_url]);
  }
  return (name) => {
    if (!name) return null;
    const k = nameKey(name);
    const hit = exact.get(k) ?? person.get(personKey(k));
    if (hit) return hit;
    const words = k.split(" ");
    const one = (list: string[] | undefined) => (list && new Set(list).size === 1 ? list[0] : null);
    if (words.length === 1) return one(first.get(words[0]));
    // A saved one-word name ("Cherry") for a longer name ("Cherry Boi").
    return exact.has(words[0]) && one(first.get(words[0])) ? exact.get(words[0])! : null;
  };
}
