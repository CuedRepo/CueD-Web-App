// Reads Manifest by TMN's workshops (Kasavanahalli) for the daily import (lib/import-runner.ts). Pure: it only parses
// the JSON it is given, so it's safe to unit test.
//
// What it looks like (checked 2026-12-27): manifest.twinmenot.com draws its workshop cards from a public JSON list,
// https://manifest.twinmenot.com/api/workshops-public?type=workshop ({ workshops: [...] }), the same one its home page
// loads. Each workshop has an id, title, artist_name, image_url (a poster), razorpay_link (where dancers pay), is_active
// and workshop_sessions: one per class, with its own id, session_title ("Bardaasht Workshop"), date (UTC),
// duration_minutes, total_seats, seats_sold, youtube_link / instagram_link, and either pricing_tiers
// ([{ tier_name: "Phase 1", price: "850", tier_seats: 10 }, …, { tier_name: "OTS", … }]) or a flat cost. Combo
// passes are sessions too ("Combo - Bardaasht x Shikdum", "All 3 Workshops") and are skipped.
// Taken: artist, song, time, length, price and phases, spots, the poster, a clip and the payment link.

import type { ImportSession } from "./import-vins";
import type { PriceTier } from "./price-tiers";

export const MANIFEST_ORIGIN = "https://manifest.twinmenot.com";
export const MANIFEST_API_URL = `${MANIFEST_ORIGIN}/api/workshops-public?type=workshop`;
export const MANIFEST_WORKSHOPS_URL = `${MANIFEST_ORIGIN}/workshops`;

export type ManifestTier = { tier_name?: string | null; price?: string | number | null; tier_seats?: string | number | null };
export type ManifestSession = {
  id?: number | string | null;
  session_title?: string | null;
  date?: string | null;
  duration_minutes?: number | string | null;
  total_seats?: number | string | null;
  seats_sold?: number | string | null;
  is_active?: boolean | null;
  cost?: string | number | null;
  use_tiered_pricing?: boolean | null;
  pricing_tiers?: ManifestTier[] | null;
  youtube_link?: string | null;
  instagram_link?: string | null;
};
export type ManifestWorkshop = {
  id?: number | string | null;
  title?: string | null;
  artist_name?: string | null;
  image_url?: string | null;
  razorpay_link?: string | null;
  is_active?: boolean | null;
  event_type?: string | null;
  workshop_sessions?: ManifestSession[] | null;
};

const HTTPS = /^https:\/\/[^\s"'()<>\\]{3,490}$/i;
const num = (v: unknown): number | null => {
  const n = Number(v);
  return v == null || v === "" || !Number.isFinite(n) ? null : Math.round(n);
};
const tidy = (s: string | null | undefined) => (s ?? "").replace(/[\p{Extended_Pictographic}‍️]/gu, "").replace(/\s+/g, " ").trim();

/** The list inside the API's answer ({ workshops: [...] }), or null when it isn't one. */
export function manifestList(body: unknown): ManifestWorkshop[] | null {
  const list = (body as { workshops?: unknown } | null)?.workshops;
  return Array.isArray(list) ? (list as ManifestWorkshop[]) : null;
}

/** Combo and multi-class passes, which aren't classes of their own. */
export const isComboSession = (title: string) => /^\s*combo\b|\bcombo\s*[-–:]|^\s*all\s+(\d+|two|three|four)\b|\bboth\s+(workshops|classes)\b/i.test(title);

/** "Bardaasht Workshop " → "Bardaasht"; "Aaj Jaane Ki (Chair Choreography Workshop)" → "Aaj Jaane Ki (Chair Choreography)". */
export function manifestSong(title: string): string {
  const s = tidy(title).replace(/\s+workshop(?=\s*\)|\s*$)/gi, "").replace(/\(\s*\)/g, "").trim();
  return s || tidy(title) || "Workshop";
}

const ON_THE_SPOT = /^(ots|on[\s-]*the[\s-]*spot|at\s+the\s+door|walk[\s-]*in)$/i;

/**
 * Price and phases. With tiers: the last tier you can book online is the regular price and the ones before it are
 * phases, each for the first N spots in total ("Phase 1" 10, "Phase 2" 70 → first 10, then first 80). An on-the-spot
 * tier ("OTS") is left out: it's only sold at the door. Without tiers, the flat cost.
 */
export function manifestPrice(s: ManifestSession): Pick<ImportSession, "price_inr" | "price_tiers"> {
  const tiers = (s.use_tiered_pricing !== false ? s.pricing_tiers ?? [] : [])
    .map((t) => ({ label: tidy(t.tier_name) || "Phase", price: num(t.price), seats: num(t.tier_seats) }))
    .filter((t): t is { label: string; price: number; seats: number | null } => t.price != null && t.price > 0);
  const online = tiers.filter((t) => !ON_THE_SPOT.test(t.label));
  if (!online.length) return { price_inr: num(s.cost), price_tiers: null };
  const regular = online[online.length - 1];
  let upTo = 0;
  const phases: PriceTier[] = [];
  for (const t of online.slice(0, -1)) {
    if (t.price >= regular.price) continue;
    upTo += t.seats && t.seats > 0 ? t.seats : 0;
    phases.push({ label: t.label.slice(0, 30), price_inr: t.price, ...(upTo > 0 ? { seats: upTo } : {}) });
  }
  return { price_inr: regular.price, price_tiers: phases.length ? phases.slice(0, 4) : null };
}

const videoOf = (s: ManifestSession): string | null => {
  for (const v of [s.youtube_link, s.instagram_link]) {
    const u = (v ?? "").trim();
    if (/^https:\/\/(www\.)?(youtube\.com|youtu\.be)\//i.test(u)) return u;
    if (/^https:\/\/(www\.)?instagram\.com\/(p|reel|reels|tv)\/[A-Za-z0-9_-]+/i.test(u)) return u.split("?")[0];
  }
  return null;
};

/** Every active class (combos aside) as a session, once each. Past ones are kept (the runner drops them). */
export function parseManifest(list: unknown): ImportSession[] {
  if (!Array.isArray(list)) return [];
  const out: ImportSession[] = [];
  const seen = new Set<string>();
  for (const w of list as ManifestWorkshop[]) {
    if (!w || w.is_active === false || (w.event_type && w.event_type !== "workshop")) continue;
    const artist = tidy(w.artist_name) || "Manifest";
    const poster = (w.image_url ?? "").trim();
    const pay = (w.razorpay_link ?? "").trim();
    for (const s of w.workshop_sessions ?? []) {
      if (!s || s.is_active === false) continue;
      const id = String(s.id ?? "").trim();
      const t = Date.parse(s.date ?? "");
      const title = tidy(s.session_title) || tidy(w.title);
      if (!/^\d{1,10}$/.test(id) || Number.isNaN(t) || isComboSession(title)) continue;
      const song = manifestSong(title);
      // The same class listed twice (two workshop entries with one session each) comes in once.
      const twin = `${artist.toLowerCase()}|${song.toLowerCase()}|${t}`;
      if (seen.has(twin)) continue;
      seen.add(twin);
      const capacity = num(s.total_seats);
      out.push({
        key: `manifest:${id}`,
        artist: artist.slice(0, 120),
        song: song.slice(0, 160),
        starts_at: new Date(t).toISOString(),
        duration_minutes: Math.max(30, Math.min(600, num(s.duration_minutes) ?? 120)),
        ...manifestPrice(s),
        url: HTTPS.test(pay) ? pay : MANIFEST_WORKSHOPS_URL,
        poster_url: HTTPS.test(poster) ? poster : null,
        capacity: capacity && capacity > 0 ? capacity : null,
        seats_filled: Math.max(0, Math.min(num(s.seats_sold) ?? 0, capacity && capacity > 0 ? capacity : Infinity)),
        video_url: videoOf(s),
      });
    }
  }
  // "Aanchal" next to "Aanchal Chandna": the one-word name is the same person, so use the full one.
  const full = new Map<string, Set<string>>();
  for (const s of out) { const [first, ...rest] = s.artist.split(" "); if (rest.length) full.set(first.toLowerCase(), (full.get(first.toLowerCase()) ?? new Set()).add(s.artist)); }
  for (const s of out) {
    const names = s.artist.includes(" ") ? null : full.get(s.artist.toLowerCase());
    if (names?.size === 1) s.artist = [...names][0];
  }
  return out;
}
