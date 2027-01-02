// Reads workshop facts from Vins Dance Co's public website (a Wix site) for the daily import (lib/import-runner.ts).
// Pure: it only parses HTML it is given, so it's safe to unit test. Taken: the facts (artist, song, date, time, price,
// the page's own URL) and the event's own image (its og:image, served from Wix, shown on the card). Never videos or
// descriptions.
//
// What Vins's pages look like (checked 2026-12-11):
//   /workshops lists events as links to /events/<slug>.
//   Each event page's title is the artist plus a month, typed loosely: "Sahil-dec | Vins Dance Co", "Abhi dec | …".
//   The real sessions are the ticket rows, one per song: "Mithe ras se, 12th,4pm" ₹850.00, "Sawarloon, 12th dec, 1pm",
//   "Mahiya, sunday, 12pm". The event's own Wix date and time are often placeholders (12:00 am – 12:59 pm), so they
//   only help to find the month and year. Past events say "Tickets are not on sale" and have no rows.
//   Chennai events live on the same site; only pages with a Bengaluru (Koramangala) address are taken.

export const VINS_ORIGIN = "https://www.vinsdanceco.com";
export const VINS_LISTING_URL = `${VINS_ORIGIN}/workshops`;

/** One class read from a studio's site, as the import runner (lib/import-runner.ts) saves it. */
import type { PriceTier } from "./price-tiers";
export type ImportSession = {
  /** Stable id for this session across runs, e.g. vins:<event slug>:<song>. */
  key: string;
  artist: string;
  song: string;
  /** ISO, UTC. */
  starts_at: string;
  duration_minutes: number;
  price_inr: number | null;
  /** Where dancers book, on the studio's own site (or its payment page). */
  url: string;
  /** The studio's own image for the class (card-sized), or null. */
  poster_url: string | null;
  /** Only when the studio's site says (Rtribe does): spots in the class and how many are taken. Kept up to date. */
  capacity?: number | null;
  seats_filled?: number;
  /** Only when the studio's site gives them: the artist's Instagram handle and a choreo clip. Set when a listing is created. */
  artist_instagram?: string | null;
  video_url?: string | null;
  /** Early bird / phase prices before price_inr (lib/price-tiers.ts), when the studio's site shows them; null clears. */
  price_tiers?: PriceTier[] | null;
};
/** Vins sessions: key vins:<event slug>:<song>; url is the event page; the poster is the event's image from Wix. */
export type VinsSession = ImportSession;

export type VinsEvent = { slug: string; url: string; sessions: VinsSession[]; skipped?: string };

const WIX_MEDIA = /^https:\/\/static\.wixstatic\.com\/media\/([A-Za-z0-9_~.-]{5,120}\.(?:jpe?g|png|webp|gif))(?:[/?#]|$)/i;

/**
 * The event's image from its og:image. Wix gives the full-size original (often 4000-6000 px wide), so a Wix image is
 * asked for at card size instead: up to 1200 px, the format the browser prefers (AVIF/WebP). Any other image is kept as
 * is if it's a plain https link. Null when there is none.
 */
export function posterFromPage(html: string): string | null {
  const raw = metaContent(html, "og:image");
  if (!raw) return null;
  const wix = raw.match(WIX_MEDIA);
  if (wix) return `https://static.wixstatic.com/media/${wix[1]}/v1/fit/w_1200,h_1200,q_85,enc_auto/${wix[1]}`;
  return /^https:\/\/[^\s"'()<>\\]{3,490}$/i.test(raw) ? raw : null;
}

const MONTHS = ["jan", "feb", "mar", "apr", "may", "jun", "jul", "aug", "sep", "oct", "nov", "dec"];
const MONTH_WORD = /^(jan|feb|mar|apr|may|jun|jul|aug|sep|sept|oct|nov|dec)[a-z]*$/;
const WEEKDAYS = ["sunday", "monday", "tuesday", "wednesday", "thursday", "friday", "saturday"];
const DEFAULT_MINUTES = 120;

/** /events/<slug> links on the listing page, in page order, without repeats. */
export function eventLinks(html: string): string[] {
  const out: string[] = [];
  const re = /href="(?:https?:\/\/(?:www\.)?vinsdanceco\.com)?\/events\/([a-z0-9][a-z0-9-]{0,120})(?:[?#][^"]*)?"/gi;
  for (const m of html.matchAll(re)) {
    const slug = m[1].toLowerCase();
    if (!out.includes(slug)) out.push(slug);
  }
  return out;
}

const ENTITIES: Record<string, string> = { amp: "&", lt: "<", gt: ">", quot: '"', apos: "'", nbsp: " ", "#39": "'", "#8377": "₹", "#x20b9": "₹" };
export function decode(s: string) {
  return s.replace(/&(#?x?[0-9a-z]+);/gi, (all, e: string) => {
    const k = e.toLowerCase();
    if (ENTITIES[k]) return ENTITIES[k];
    if (/^#x[0-9a-f]+$/.test(k)) return String.fromCodePoint(parseInt(k.slice(2), 16));
    if (/^#\d+$/.test(k)) return String.fromCodePoint(Number(k.slice(1)));
    return all;
  });
}

/** The page's visible text, one text node per line (scripts and styles dropped). */
export function visibleText(html: string): string[] {
  return decode(
    html
      .replace(/<(script|style|noscript|svg)\b[\s\S]*?<\/\1>/gi, "\n")
      .replace(/<[^>]+>/g, "\n"),
  )
    .split("\n")
    .map((l) => l.replace(/\s+/g, " ").trim())
    .filter(Boolean);
}

function metaContent(html: string, prop: string): string | null {
  const re = new RegExp(`<meta[^>]+(?:property|name)="${prop}"[^>]*>`, "i");
  const tag = html.match(re)?.[0];
  const c = tag?.match(/content="([^"]*)"/i)?.[1];
  return c == null ? null : decode(c).trim();
}

const titleWord = (w: string) => (/^[A-Z0-9]{2,4}$/.test(w) ? w : w.charAt(0).toUpperCase() + w.slice(1).toLowerCase());
const titleCase = (s: string) => s.split(/\s+/).filter(Boolean).map(titleWord).join(" ");

/**
 * The artist from the event's title: "Sahil-dec | Vins Dance Co" → "Sahil", "nandini pillai dec" → "Nandini Pillai",
 * "DMK DEC" → "DMK", "Pravin agawane intensive march" → "Pravin Agawane". Words for months, years and event types go.
 */
export function artistFromTitle(title: string): string {
  const name = title.split("|")[0].trim();
  const words = name
    .split(/[\s_-]+/)
    .filter(Boolean)
    .filter((w) => {
      const l = w.toLowerCase();
      return !MONTH_WORD.test(l) && !/^(19|20)\d\d$/.test(l) && !/^\d{1,2}$/.test(l)
        && !["intensive", "workshop", "workshops", "che", "chennai", "blr", "bangalore", "bengaluru"].includes(l);
    });
  return titleCase((words.length ? words : name.split(/[\s_-]+/)).join(" "));
}

type DayRef = { day: number; month: number | null } | { weekday: number };

function readDay(s: string): DayRef | null {
  const t = s.trim().toLowerCase().replace(/\./g, "");
  const wd = WEEKDAYS.findIndex((d) => t === d || t === d.slice(0, 3));
  if (wd >= 0) return { weekday: wd };
  const a = t.match(/^(\d{1,2})(?:st|nd|rd|th)?\s*(?:of\s+)?([a-z]+)?$/); // "12th", "12th dec", "12 december"
  const b = t.match(/^([a-z]+)\s+(\d{1,2})(?:st|nd|rd|th)?$/); // "dec 12th"
  if (!a && !b) return null;
  const [dayStr, monStr] = a ? [a[1], a[2]] : [b![2], b![1]];
  const day = Number(dayStr);
  if (!(day >= 1 && day <= 31)) return null;
  const month = monStr ? MONTHS.indexOf(monStr.slice(0, 3)) : -1;
  if (monStr && month < 0) return null;
  return { day, month: month >= 0 ? month : null };
}

/** "4pm", "12 pm", "1:30pm", "4.30 p.m." → minutes after midnight. */
export function readTime(s: string): number | null {
  const m = s.trim().toLowerCase().replace(/\s+/g, "").match(/^(\d{1,2})(?:[:.](\d{2}))?(a|p)\.?m\.?$/);
  if (!m) return null;
  const h = Number(m[1]);
  const min = Number(m[2] ?? 0);
  if (h < 1 || h > 12 || min > 59) return null;
  return ((h % 12) + (m[3] === "p" ? 12 : 0)) * 60 + min;
}

type Row = { song: string; day: DayRef; minutes: number; price: number | null };

/** A ticket row's name: "<song>, <day>, <time>". */
const ROW = /^(.{1,80}?)\s*,\s*([^,]{1,20}?)\s*,\s*(\d{1,2}(?:[:.]\d{2})?\s*[ap]\.?\s*m\.?)$/i;
const RUPEES = /₹\s*([\d,]+)(?:\.\d{1,2})?/;

/** A ticket row with no day, "<song>, <time>" ("dum dum, 5pm"): the class is on the event's own date. */
const ROW_NO_DAY = /^(.{1,80}?)\s*,\s*(\d{1,2}(?:[:.]\d{2})?\s*[ap]\.?\s*m\.?)$/i;
/** Stray punctuation Vins sometimes types between parts ("10th jan,. 12pm"). */
const tidy = (l: string) => l.replace(/,\s*[.;]+\s*/g, ", ").trim();

/** The event's own date from its date line ("09 Jan 2027, 12:00 am – 11:50 pm"), for rows that give no day. */
export function eventDay(lines: string[]): DayRef | null {
  for (const l of lines) {
    const m = l.toLowerCase().match(/^(\d{1,2})\s+(jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*\s+(?:19|20)\d\d\s*,/);
    if (m) return { day: Number(m[1]), month: MONTHS.indexOf(m[2]) };
  }
  return null;
}

/** Ticket rows and the price shown after each one (the first ₹ amount after it; the service fee comes second). */
export function ticketRows(raw: string[]): Row[] {
  const rows: Row[] = [];
  const lines = raw.map(tidy);
  const fallback = eventDay(raw);
  for (let i = 0; i < lines.length; i++) {
    const full = lines[i].match(ROW);
    // (Not a date line such as "23 Mar 2026, 7:00 pm – 25 Mar 2026, 11:00 pm".)
    const short = full || !fallback || /\b(?:19|20)\d\d\b|[–—]/.test(lines[i]) ? null : lines[i].match(ROW_NO_DAY);
    const m = full ?? (short ? [short[0], short[1], "", short[2]] : null);
    if (!m) continue;
    const day = full ? readDay(m[2]) : fallback;
    const minutes = readTime(m[3]);
    if (!day || minutes == null) continue;
    let price: number | null = null;
    for (let j = i + 1; j < Math.min(lines.length, i + 8); j++) {
      if (ROW.test(lines[j]) || (fallback && ROW_NO_DAY.test(lines[j]))) break;
      const p = lines[j].match(RUPEES);
      if (p) { price = Number(p[1].replace(/,/g, "")); break; }
    }
    // The same ticket can appear twice (a summary and the selector): keep the first.
    if (!rows.some((r) => r.song.toLowerCase() === m[1].toLowerCase() && r.minutes === minutes)) {
      rows.push({ song: m[1].trim(), day, minutes, price });
    }
  }
  return rows;
}

const pad = (n: number) => String(n).padStart(2, "0");
const istIso = (y: number, mo: number, d: number, minutes: number) =>
  new Date(`${y}-${pad(mo + 1)}-${pad(d)}T${pad(Math.floor(minutes / 60))}:${pad(minutes % 60)}:00+05:30`).toISOString();

/** The year that puts day/month nearest after `now` (a date more than 60 days back means next year). */
export function yearFor(month: number, day: number, now: number): number {
  const y = new Date(now + 5.5 * 3600_000).getUTCFullYear();
  const t = Date.parse(`${y}-${pad(month + 1)}-${pad(day)}T00:00:00+05:30`);
  return t < now - 60 * 86_400_000 ? y + 1 : t > now + 300 * 86_400_000 ? y - 1 : y;
}

/** A month hint for rows that give only a day ("12th"): the first month named in the date line, description or title. */
function monthHint(texts: string[]): { month: number; year: number | null } | null {
  for (const t of texts) {
    const m = t.toLowerCase().match(/\b(\d{1,2})(?:st|nd|rd|th)?\s+(jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*\.?(?:,?\s+((?:19|20)\d\d))?/);
    if (m) return { month: MONTHS.indexOf(m[2]), year: m[3] ? Number(m[3]) : null };
  }
  for (const t of texts) {
    const w = t.toLowerCase().split(/[^a-z]+/).find((x) => MONTH_WORD.test(x));
    if (w) return { month: MONTHS.indexOf(w.slice(0, 3)), year: null };
  }
  return null;
}

/** True when the page gives a Bengaluru address (Chennai events are on the same site). */
export function isBengaluru(lines: string[]): boolean {
  return lines.some((l) => /koramangala|bengaluru|bangalore/i.test(l));
}

/**
 * Every session on one event page. Rows that give a weekday ("sunday") take the first such day on or after the
 * earliest dated row. Each session runs until the next one that day starts, up to 2 hours (Vins's usual slot).
 */
export function parseEventPage(html: string, slug: string, now: number = Date.now()): VinsEvent {
  const url = `${VINS_ORIGIN}/events/${slug}`;
  const lines = visibleText(html);
  const title = metaContent(html, "og:title") ?? html.match(/<title>([^<]*)<\/title>/i)?.[1] ?? slug;
  if (!isBengaluru(lines)) return { slug, url, sessions: [], skipped: "not in Bengaluru" };
  const rows = ticketRows(lines);
  if (!rows.length) return { slug, url, sessions: [], skipped: "no tickets on sale" };
  const artist = artistFromTitle(decode(title));
  const poster = posterFromPage(html);
  const desc = metaContent(html, "og:description") ?? metaContent(html, "description") ?? "";
  const hint = monthHint([...lines.filter((l) => /\b(19|20)\d\d\b/.test(l)), desc, decode(title), slug.replace(/-/g, " ")]);

  // Dated rows first, so weekday rows can follow them.
  const dated: { row: Row; y: number; mo: number; d: number }[] = [];
  for (const row of rows) {
    if (!("day" in row.day)) continue;
    const mo = row.day.month ?? hint?.month;
    if (mo == null) continue;
    const y = hint?.year && row.day.month == null ? hint.year : yearFor(mo, row.day.day, now);
    dated.push({ row, y, mo, d: row.day.day });
  }
  const anchor = dated.map((x) => Date.UTC(x.y, x.mo, x.d)).sort((a, b) => a - b)[0];
  const all = [...dated];
  for (const row of rows) {
    if (!("weekday" in row.day) || anchor == null) continue;
    const t = new Date(anchor);
    while (t.getUTCDay() !== row.day.weekday) t.setUTCDate(t.getUTCDate() + 1);
    all.push({ row, y: t.getUTCFullYear(), mo: t.getUTCMonth(), d: t.getUTCDate() });
  }

  const starts = all.map((x) => ({ ...x, iso: istIso(x.y, x.mo, x.d, x.row.minutes) })).sort((a, b) => a.iso.localeCompare(b.iso));
  const keys = new Set<string>();
  const sessions: VinsSession[] = starts.map((x, i) => {
    const next = starts.slice(i + 1).find((n) => n.y === x.y && n.mo === x.mo && n.d === x.d);
    const gap = next ? (Date.parse(next.iso) - Date.parse(x.iso)) / 60_000 : DEFAULT_MINUTES;
    const songKey = x.row.song.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "") || "session";
    let key = `vins:${slug}:${songKey}`;
    if (keys.has(key)) key += `:${x.iso.slice(0, 10)}`;
    keys.add(key);
    return {
      key,
      artist,
      song: titleCase(x.row.song.replace(/[-_]+/g, " ")), // "Jigar-ka-tukda" → "Jigar Ka Tukda"
      starts_at: x.iso,
      duration_minutes: Math.max(45, Math.min(DEFAULT_MINUTES, gap)),
      price_inr: x.row.price,
      url,
      poster_url: poster,
    };
  });
  return { slug, url, sessions };
}
