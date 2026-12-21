// Reads Rtribe Dance & Wellness Space's workshops for the daily import (lib/import-runner.ts). Pure: it only parses the
// JSON it is given, so it's safe to unit test.
//
// What it looks like (checked 2026-12-13): rtribednw.in draws its workshop cards from a public JSON list,
// https://admin.rtribednw.in/api/workshops, the same one its home page loads. Each item has an id, title, date and
// end_date (a calendar day at 00:00 UTC), start_time/end_time ("17:00:00", Bengaluru time), current_price (follows
// their early-bird tiers), capacity, enrolled_count, status ("published"), poster_filename (a full image URL),
// artist_name, song_name and instructor_instagram (often blank) and promo_video_url (sometimes an Instagram reel).
// Dancers book at https://rtribednw.in/workshop?id=<id>.
// Taken: artist, song, date, times, price, spots, the poster, the artist's handle and the reel. Not the description.

import type { ImportSession } from "./import-vins";
import type { PriceTier } from "./price-tiers";

export const RTRIBE_API_URL = "https://admin.rtribednw.in/api/workshops";
export const RTRIBE_BOOK_URL = "https://rtribednw.in/workshop?id=";

export type RtribeWorkshop = {
  id: number | string;
  title?: string | null;
  date?: string | null;
  end_date?: string | null;
  start_time?: string | null;
  end_time?: string | null;
  price?: string | number | null;
  current_price?: string | number | null;
  capacity?: number | null;
  enrolled_count?: number | null;
  status?: string | null;
  poster_filename?: string | null;
  artist_name?: string | null;
  song_name?: string | null;
  instructor_instagram?: string | null;
  promo_video_url?: string | null;
};

/** The listing's price and tiers from Rtribe's current and listed price. */
export function rtribePrice(current: number | null, listed: number | null): { price_inr: number | null; price_tiers: PriceTier[] | null } {
  if (current != null && listed != null && current < listed) return { price_inr: listed, price_tiers: [{ label: "Early bird", price_inr: current }] };
  return { price_inr: current ?? listed, price_tiers: null };
}

const HTTPS = /^https:\/\/[^\s"'()<>\\]{3,490}$/i;
const pad = (n: number) => String(n).padStart(2, "0");

/** Text without emoji and other symbols, single-spaced: "Trishala’s Workshop ✨" → "Trishala’s Workshop". */
export function clean(s: string | null | undefined): string {
  return (s ?? "")
    .replace(/[\p{Extended_Pictographic}‍️]/gu, "")
    .replace(/\s+/g, " ")
    .trim()
    .replace(/[\s\-–|:,]+$/, "");
}

/** The calendar day of a date field (Bengaluru), or null. "2026-12-18T00:00:00.000Z" → "2026-12-18". */
export function dayOf(v: string | null | undefined): string | null {
  const t = Date.parse(v ?? "");
  if (Number.isNaN(t)) return null;
  // A day saved as Bengaluru midnight comes back as 18:30 UTC the day before; +5:30 puts both on the right day.
  return new Date(t + 5.5 * 3600_000).toISOString().slice(0, 10);
}

/** "17:00:00" → minutes after midnight. */
export function minutesOf(v: string | null | undefined): number | null {
  const m = (v ?? "").match(/^(\d{1,2}):(\d{2})/);
  if (!m) return null;
  const h = Number(m[1]), min = Number(m[2]);
  return h <= 23 && min <= 59 ? h * 60 + min : null;
}

/** The handle from an Instagram link or "@handle": "https://www.instagram.com/trishala_saxena?x=1" → "trishala_saxena". */
export function handleOf(v: string | null | undefined): string | null {
  const s = (v ?? "").trim();
  const h = s.match(/instagram\.com\/([A-Za-z0-9._]{1,30})/i)?.[1] ?? s.replace(/^@/, "");
  return /^[A-Za-z0-9._]{1,30}$/.test(h) && !/^(p|reel|reels|tv|stories)$/i.test(h) ? h : null;
}

/**
 * Artist and song when the fields are blank, from the title:
 *   "Trishala’s Semi-Classical Workshop ✨"            → artist "Trishala"
 *   "Heels Pop-Up Classez with Varsha Rajesh ❤️‍🔥"     → artist "Varsha Rajesh", song "Heels Pop-Up Classez"
 *   "Leonel Sequeira - Ba Ba Bad & Teach me how to Dougie" → artist "Leonel Sequeira", song "Ba Ba Bad & Teach me how to Dougie"
 *   "Christmas Dance Riot | Mackly x Rtribe"           → artist "Mackly x Rtribe", song "Christmas Dance Riot"
 */
export function fromTitle(title: string): { artist: string | null; song: string | null } {
  const t = clean(title);
  const bar = t.split("|").map((x) => x.trim());
  if (bar.length > 1 && bar[1]) return { artist: bar[1], song: bar[0] || null };
  const poss = t.match(/^(.{2,40}?)[’']s\b\s*(.*)$/);
  if (poss) {
    const rest = poss[2].split(/\s+[-–]\s+/);
    return { artist: poss[1].trim(), song: rest.length > 1 ? clean(rest.slice(1).join(" - ")) : null };
  }
  const withM = t.match(/^(.*?)\s+with\s+(.{2,40})$/i);
  if (withM) return { artist: clean(withM[2]), song: clean(withM[1]) || null };
  const dash = t.split(/\s+[-–]\s+/);
  if (dash.length > 1) return { artist: dash[0].trim(), song: clean(dash.slice(1).join(" - ")) };
  return { artist: null, song: t || null };
}

const num = (v: unknown): number | null => {
  const n = Number(v);
  return v == null || v === "" || !Number.isFinite(n) ? null : Math.round(n);
};

/** Every published workshop as a session. Past ones are kept (the runner drops them). */
export function parseRtribe(list: unknown): ImportSession[] {
  if (!Array.isArray(list)) return [];
  const out: ImportSession[] = [];
  for (const w of list as RtribeWorkshop[]) {
    if (!w || (w.status && w.status !== "published")) continue;
    const id = String(w.id ?? "").trim();
    const day = dayOf(w.date);
    const start = minutesOf(w.start_time);
    if (!/^\d{1,10}$/.test(id) || !day || start == null) continue;
    const end = minutesOf(w.end_time);
    let mins = end == null ? 120 : end - start;
    if (mins <= 0) mins += 24 * 60;

    const guess = fromTitle(w.title ?? "");
    const artist = clean(w.artist_name) || guess.artist || "Rtribe";
    let song = clean(w.song_name) || guess.song || clean(w.title) || "Workshop";
    // A workshop over several days ("18 to 20 Dec") is one booking: one listing on its first day, saying so.
    const last = dayOf(w.end_date);
    if (last && last > day) {
      const days = Math.round((Date.parse(last) - Date.parse(day)) / 86_400_000) + 1;
      if (days > 1 && days <= 14) song = `${song} (${days} days)`;
    }
    const poster = (w.poster_filename ?? "").trim();
    const video = (w.promo_video_url ?? "").trim();
    const capacity = num(w.capacity);
    out.push({
      key: `rtribe:${id}`,
      artist: artist.slice(0, 120),
      song: song.slice(0, 160),
      starts_at: new Date(`${day}T${pad(Math.floor(start / 60))}:${pad(start % 60)}:00+05:30`).toISOString(),
      duration_minutes: Math.max(30, Math.min(600, mins)),
      // current_price follows Rtribe's early-bird tiers; while it's below the listed price, show it as the early bird.
      ...rtribePrice(num(w.current_price), num(w.price)),
      url: `${RTRIBE_BOOK_URL}${id}`,
      poster_url: HTTPS.test(poster) ? poster : null,
      capacity: capacity && capacity > 0 ? capacity : null,
      seats_filled: Math.max(0, Math.min(num(w.enrolled_count) ?? 0, capacity && capacity > 0 ? capacity : Infinity)),
      artist_instagram: handleOf(w.instructor_instagram),
      video_url: /^https:\/\/(www\.)?instagram\.com\/(p|reel|reels|tv)\/[A-Za-z0-9_-]+/i.test(video) || /^https:\/\/(www\.)?(youtube\.com|youtu\.be)\//i.test(video) ? video.split("?")[0] : null,
    });
  }
  return out;
}
