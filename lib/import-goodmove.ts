// Reads Good Move Studios' workshops for the daily import (lib/import-runner.ts). Pure: it only parses the JSON it is
// given, so it's safe to unit test.
//
// What it looks like (checked 2026-12-27): goodmovestudios.in draws its workshop cards from a public JSON list,
// https://goodmovestudios.in/api/getWorkshop?city=bangalore ({ success, data: { data: [...] } }), the same one its
// home page loads. Each item has an id (uuid), title ("Ore Piya Masterclass Workshop"), description ("Beginner friendly
// Ore Piya Masterclass with Sanchali Gupta", "Daniel bringing Bindaas to BLR!!"), start_time (UTC), duration_min,
// image_portrait (a poster on storage.googleapis.com), video_url (an .mp4 there, sometimes), enabled, booking_status
// ("open"), location_name (usually "Good Move Studios, Koramangala", sometimes another venue) and tickets: one per
// price ("Offer Fee (first 10 slots)" with a discounted_price, "Regular Fee", "Combo (A & B)"), each with capacity,
// passes_sold and remaining. Dancers book at https://goodmovestudios.in/workshop/<id>.
// Taken: artist (from the description), song (from the title), time, length, price and early bird, spots, the poster,
// the clip, and the venue when it isn't Good Move's own. Not the FAQs or guidelines.

import type { ImportSession } from "./import-vins";
import type { PriceTier } from "./price-tiers";

export const GOODMOVE_ORIGIN = "https://goodmovestudios.in";
export const GOODMOVE_API_URL = `${GOODMOVE_ORIGIN}/api/getWorkshop?city=bangalore`;
export const GOODMOVE_BOOK_URL = `${GOODMOVE_ORIGIN}/workshop/`;

export type GoodMoveTicket = {
  name?: string | null;
  price?: number | string | null;
  discounted_price?: number | string | null;
  enabled?: boolean | null;
  capacity?: number | string | null;
  passes_sold?: number | string | null;
};

export type GoodMoveWorkshop = {
  id?: string | null;
  type?: string | null;
  title?: string | null;
  description?: string | null;
  start_time?: string | null;
  duration_min?: number | string | null;
  image_portrait?: string | null;
  image_landscape?: string | null;
  video_url?: string | null;
  enabled?: boolean | null;
  booking_status?: string | null;
  location_name?: string | null;
  city_slug?: string | null;
  tickets?: GoodMoveTicket[] | null;
};

const HTTPS = /^https:\/\/[^\s"'()<>\\]{3,490}$/i;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const num = (v: unknown): number | null => {
  const n = Number(v);
  return v == null || v === "" || !Number.isFinite(n) ? null : Math.round(n);
};
const tidy = (s: string | null | undefined) => (s ?? "").replace(/[\p{Extended_Pictographic}‍️]/gu, "").replace(/\s+/g, " ").trim();

/** The list inside the API's answer ({ data: { data: [...] } }), or null when it isn't one. */
export function goodMoveList(body: unknown): GoodMoveWorkshop[] | null {
  const d = (body as { data?: { data?: unknown } | unknown[] } | null)?.data;
  const list = Array.isArray(d) ? d : (d as { data?: unknown } | undefined)?.data;
  return Array.isArray(list) ? (list as GoodMoveWorkshop[]) : null;
}

const STYLE = /\s+(masterclass|dance|semi[- ]?classical|bharatanatyam|kathak|contemporary|hip[- ]?hop|bollywood|choreo(graphy)?|beginners?|open|special)$/i;

/** The song from the title: "Ore Piya Masterclass Workshop" → "Ore Piya", "Thaalam Trip Bharatanatyam Workshop" → "Thaalam Trip". */
export function songOf(title: string): string {
  let s = tidy(title).replace(/\s+workshop!*$/i, "");
  for (let i = 0; i < 3 && STYLE.test(s); i++) s = s.replace(STYLE, "");
  return s.trim() || tidy(title) || "Workshop";
}

const NAME = "([A-Z][\\p{L}'.-]+(?:\\s+[A-Z][\\p{L}'.-]+){0,2})";

/**
 * The artist from the description: "…Masterclass with Sanchali Gupta" → "Sanchali Gupta", "Daniel bringing Bindaas to
 * BLR!!" → "Daniel", "Aiswarya Rashmi bringing a Bharatanatyam Choreo…" → "Aiswarya Rashmi". Null when it doesn't say.
 */
export function artistOf(description: string | null | undefined): string | null {
  const d = tidy(description).replace(/!+/g, " ").replace(/\s+/g, " ");
  const withName = d.match(new RegExp(`\\b(?:with|by|ft\\.?|featuring)\\s+${NAME}`, "u"))?.[1];
  const lead = d.match(new RegExp(`^${NAME}\\s+(?:is\\s+)?(?:bringing|brings|presents|is back|returns|teaching|teaches)\\b`, "u"))?.[1];
  const name = (withName ?? lead ?? "").trim();
  return name && name.length <= 60 ? name : null;
}

const isCombo = (t: GoodMoveTicket) => /\bcombo\b|\bboth\b|\ball\s+(classes|workshops)\b/i.test(t.name ?? "");

/**
 * Price, early bird and spots from the tickets (combos aside). The regular price is the "Regular" ticket's (else the
 * highest single price); an offer ticket's discounted price below it is the early bird, for "first N slots" when its
 * name says so. Spots: the single tickets' capacities added up; taken: every pass sold, combos too (a combo takes a
 * spot in each class).
 */
export function goodMovePrice(tickets: GoodMoveTicket[] | null | undefined): Pick<ImportSession, "price_inr" | "price_tiers" | "capacity" | "seats_filled"> {
  const on = (tickets ?? []).filter((t) => t && t.enabled !== false);
  const singles = on.filter((t) => !isCombo(t));
  const pay = (t: GoodMoveTicket) => num(t.discounted_price) ?? num(t.price);
  const regularTicket = singles.find((t) => /\bregular\b/i.test(t.name ?? "")) ?? null;
  const regular = regularTicket ? pay(regularTicket) : Math.max(...singles.map((t) => num(t.price) ?? -1), -1);
  const price_inr = regular != null && regular >= 0 ? regular : null;

  let price_tiers: PriceTier[] | null = null;
  const offers = singles.filter((t) => t !== regularTicket && pay(t) != null && price_inr != null && (pay(t) as number) < price_inr);
  if (offers.length) {
    const o = offers.sort((a, b) => (pay(a) as number) - (pay(b) as number))[0];
    const seats = num((o.name ?? "").match(/first\s+(\d{1,3})\s*(?:slots?|spots?|seats?)?/i)?.[1]) ?? num(o.capacity);
    price_tiers = [{ label: "Early bird", price_inr: pay(o) as number, ...(seats && seats > 0 ? { seats } : {}) }];
  }

  const capacity = singles.reduce((n, t) => n + Math.max(0, num(t.capacity) ?? 0), 0);
  const sold = on.reduce((n, t) => n + Math.max(0, num(t.passes_sold) ?? 0), 0);
  return {
    price_inr,
    price_tiers,
    capacity: capacity > 0 ? capacity : null,
    seats_filled: capacity > 0 ? Math.min(sold, capacity) : 0,
  };
}

/** "Good Move Studios, Koramangala" is home; any other venue ("Dhurii Academy of Art, Domlur") is named on the listing. */
export function otherVenue(location: string | null | undefined): string | null {
  const l = tidy(location);
  return l && !/good\s*move/i.test(l) ? l.slice(0, 80) : null;
}

/** Every open, enabled Bengaluru workshop as a session. Past ones are kept (the runner drops them). */
export function parseGoodMove(list: unknown): ImportSession[] {
  if (!Array.isArray(list)) return [];
  const out: ImportSession[] = [];
  for (const w of list as GoodMoveWorkshop[]) {
    if (!w || w.enabled === false || (w.type && !/workshop/i.test(w.type))) continue;
    if (w.booking_status && !/^open$/i.test(w.booking_status)) continue;
    if (w.city_slug && w.city_slug !== "bangalore") continue;
    const id = String(w.id ?? "").trim();
    const t = Date.parse(w.start_time ?? "");
    if (!UUID.test(id) || Number.isNaN(t)) continue;
    const venue = otherVenue(w.location_name);
    const song = songOf(w.title ?? "");
    const poster = (w.image_portrait || w.image_landscape || "").trim();
    const video = (w.video_url ?? "").trim();
    out.push({
      key: `goodmove:${id}`,
      artist: (artistOf(w.description) ?? "Good Move").slice(0, 120),
      song: (venue ? `${song} (at ${venue})` : song).slice(0, 160),
      starts_at: new Date(t).toISOString(),
      duration_minutes: Math.max(30, Math.min(600, num(w.duration_min) ?? 120)),
      ...goodMovePrice(w.tickets),
      url: `${GOODMOVE_BOOK_URL}${id}`,
      poster_url: HTTPS.test(poster) ? poster : null,
      video_url: HTTPS.test(video) && /\.(mp4|webm|mov)$/i.test(video.split("?")[0]) ? video : null,
    });
  }
  // "with Sanchali!" next to "with Sanchali Gupta": the one-word name is the same person, so use the full one.
  const full = new Map<string, Set<string>>();
  for (const s of out) { const [first, ...rest] = s.artist.split(" "); if (rest.length) full.set(first.toLowerCase(), (full.get(first.toLowerCase()) ?? new Set()).add(s.artist)); }
  for (const s of out) {
    const names = s.artist.includes(" ") ? null : full.get(s.artist.toLowerCase());
    if (names?.size === 1) s.artist = [...names][0];
  }
  return out;
}
