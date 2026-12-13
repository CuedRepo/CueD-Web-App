// Reads Dance Inn Bangalore's workshops from its public website (WordPress + Elementor) for the daily import
// (lib/import-runner.ts). Pure: it only parses HTML it is given, so it's safe to unit test.
//
// What the pages look like (checked 2026-12-13):
//   https://danceinn.studio/workshops/bangalore/ is one page with a block per artist: their photo (an <img> from
//   /wp-content/uploads/ with a srcset), their name as an <h2> linking to a Razorpay payment page ("Book your Slots"),
//   and one list line per class: "Dec 13 Sun | 11 am - 1 pm | Dil Dooba", "Dec 18 Friday | 5 pm - 7 pm | Akh Lad Jaave",
//   "Dec 20 Sunday | 7:30 pm - 9:30 pm | TBA". End times are given.
//   Prices aren't on the page. Each artist's Razorpay page (rzp.io/rzp/… → pages.razorpay.com/…) carries its items as
//   data: "Dil Dooba By Shreyas Amin On Dec 13 At 11am" 110000 (paise), plus a "Service Fee" item that isn't the price.
// Taken: artist, song, date, start and end time, price, the booking link and the artist's photo. Nothing else.

import { decode, readTime, yearFor, type ImportSession } from "./import-vins";

export const DANCEINN_ORIGIN = "https://danceinn.studio";
export const DANCEINN_LISTING_URL = `${DANCEINN_ORIGIN}/workshops/bangalore/`;

const MONTHS = ["jan", "feb", "mar", "apr", "may", "jun", "jul", "aug", "sep", "oct", "nov", "dec"];
const HTTPS = /^https:\/\/[^\s"'()<>\\]{3,490}$/i;

export type DanceInnArtist = { name: string; book_url: string | null; photo_url: string | null; sessions: ImportSession[] };

const strip = (s: string) => decode(s.replace(/<[^>]+>/g, " ")).replace(/\s+/g, " ").trim();
const attr = (tag: string, name: string) => {
  const v = tag.match(new RegExp(`\\s${name}="([^"]*)"`, "i"))?.[1];
  return v == null ? null : decode(v).trim();
};
const slugify = (s: string) => s.toLowerCase().normalize("NFKD").replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "") || "x";
const pad = (n: number) => String(n).padStart(2, "0");

/** The photo from an <img>: the biggest size in its srcset up to 1100 px wide (cards are small), else its src. */
export function photoFromImg(tag: string): string | null {
  const set = (attr(tag, "srcset") ?? "")
    .split(",")
    .map((c) => c.trim().match(/^(\S+)\s+(\d+)w$/))
    .filter((m): m is RegExpMatchArray => !!m)
    .map((m) => ({ url: m[1], w: Number(m[2]) }));
  const fit = set.filter((c) => c.w <= 1100).sort((a, b) => b.w - a.w)[0] ?? set.sort((a, b) => a.w - b.w)[0];
  const url = fit?.url ?? attr(tag, "src");
  return url && HTTPS.test(url) ? url : null;
}

/** "Dec 13 Sun | 11 am - 1 pm | Dil Dooba" → its parts, or null if the line isn't a class. */
export function readClassLine(line: string): { month: number; day: number; start: number; end: number; song: string } | null {
  const m = line.match(/^([A-Za-z]{3,9})\.?\s+(\d{1,2})(?:st|nd|rd|th)?\b[^|]*\|\s*([^|-]+?)\s*[-–]\s*([^|]+?)\s*\|\s*(.+)$/);
  if (!m) return null;
  const month = MONTHS.indexOf(m[1].slice(0, 3).toLowerCase());
  const day = Number(m[2]);
  const start = readTime(m[3]);
  // "11 - 1 pm" style: the end's am/pm also applies to the start.
  const end = readTime(m[4]);
  if (month < 0 || !(day >= 1 && day <= 31) || end == null) return null;
  const s = start ?? readTime(m[3] + m[4].replace(/^[\d:.\s]+/, ""));
  if (s == null) return null;
  return { month, day, start: s, end, song: m[5].trim() };
}

const titleWord = (w: string) => (w.length <= 3 && w === w.toUpperCase() ? w : w.charAt(0).toUpperCase() + w.slice(1));
const tidySong = (s: string) => {
  const t = s.replace(/\s+/g, " ").trim();
  return /^(tba|tbd|tbc|to be announced)$/i.test(t) ? "TBA" : t.split(" ").map(titleWord).join(" ");
};

/**
 * Every artist block and its classes on the Bangalore page. A block starts at an <img> from /wp-content/uploads/ (the
 * artist's photo), then the <h2> name with its booking link, then the class lines. Classes in the past are kept (the
 * runner drops them); prices are null here (see priceItems).
 */
export function parseDanceInnPage(html: string, now: number = Date.now()): DanceInnArtist[] {
  const artists: DanceInnArtist[] = [];
  let photo: string | null = null;
  const re = /<img\b[^>]*wp-content\/uploads[^>]*>|<h2\b[^>]*elementor-heading-title[^>]*>([\s\S]*?)<\/h2>|elementor-icon-list-text"\s*>([\s\S]*?)<\/span>/gi;
  for (const m of html.matchAll(re)) {
    if (m[0].startsWith("<img")) { photo = photoFromImg(m[0]); continue; }
    if (m[1] != null) {
      // Only headings that link somewhere are artists ("Bangalore | Upcoming Workshops" isn't).
      const link = m[1].match(/<a\b[^>]*>/i)?.[0];
      const name = strip(m[1]);
      if (!link || !name || name.length > 80) continue;
      // Links can hold an apostrophe ("…EnetteD'Souza"): encode it so the link is a plain, safe URL.
      const href = attr(link, "href")?.replace(/'/g, "%27") ?? null;
      artists.push({ name, book_url: href && HTTPS.test(href) ? href : null, photo_url: photo, sessions: [] });
      photo = null;
      continue;
    }
    const a = artists[artists.length - 1];
    const c = readClassLine(strip(m[2] ?? ""));
    if (!a || !c) continue;
    const y = yearFor(c.month, c.day, now);
    const startsAt = new Date(`${y}-${pad(c.month + 1)}-${pad(c.day)}T${pad(Math.floor(c.start / 60))}:${pad(c.start % 60)}:00+05:30`);
    let mins = c.end - c.start;
    if (mins <= 0) mins += 24 * 60; // runs past midnight
    const key = `danceinn:${slugify(a.name)}:${startsAt.toISOString().slice(0, 16)}`;
    if (a.sessions.some((s) => s.key === key)) continue;
    a.sessions.push({
      key,
      artist: a.name,
      song: tidySong(c.song),
      starts_at: startsAt.toISOString(),
      duration_minutes: Math.max(30, Math.min(360, mins)),
      price_inr: null,
      url: a.book_url ?? DANCEINN_LISTING_URL,
      poster_url: a.photo_url,
    });
  }
  return artists;
}

/** The items on a Razorpay payment page (name and price in ₹), without fees and taxes. */
export function priceItems(html: string): { name: string; price_inr: number }[] {
  const out: { name: string; price_inr: number }[] = [];
  const re = /"item":\{[^{}]*?"name":"((?:[^"\\]|\\.)*)"[^{}]*?"amount":(\d+)/g;
  for (const m of html.matchAll(re)) {
    let name: string;
    try { name = JSON.parse(`"${m[1]}"`) as string; } catch { name = m[1]; }
    if (/service fee|convenience|platform fee|gst|tax|donation/i.test(name)) continue;
    out.push({ name: name.trim(), price_inr: Math.round(Number(m[2]) / 100) });
  }
  return out;
}

const norm = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();

/**
 * The price for one class from its artist's payment page items: the item that names the song, else the one item
 * there is, else the price they all share. Null when it can't be told apart (better "TBA" than a wrong price).
 */
export function matchPrice(song: string, items: { name: string; price_inr: number }[]): number | null {
  if (!items.length) return null;
  const s = norm(song);
  if (s && s !== "tba") {
    const hit = items.filter((i) => norm(i.name).includes(s));
    if (hit.length && hit.every((i) => i.price_inr === hit[0].price_inr)) return hit[0].price_inr;
  }
  if (items.length === 1 || items.every((i) => i.price_inr === items[0].price_inr)) return items[0].price_inr;
  return null;
}
