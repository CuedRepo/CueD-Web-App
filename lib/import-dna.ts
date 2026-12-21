// Reads DNA (Dance n Addiction, HSR Layout)'s workshops for the daily import (lib/import-runner.ts). Pure: it only
// parses what it is given, so it's safe to unit test.
//
// What it looks like (checked 2026-12-13): DNA sells workshops on YoActiv. Its YoActiv event list
// (eventplugin.aspx?Apikey=…) is plain HTML: one card per event with a link /Event/<slug>/<id>/0, the event name in
// an <h5> ("Harsh Kumar_ 13th Dec Workshop") and its dates ("13-Dec-2026 To 13-Dec-2026"). Each event page fills
// itself from POST autofill.asmx/Vieweventdet (evnid=<id>), which returns JSON: evntname, img, fee (with YoActiv's
// fee added, or 0), desc (HTML with the prices: "First 10 - 900/- + 28 convenience fees") and session[], one per
// class: { sedte: "13 Dec", sename: "Jhalla Wallah" (the song), stime: "05:00 PM - 07:00 PM" }.
// Taken: artist, song, date, time, price and poster. Dancers book on the YoActiv event page.

import type { ImportSession } from "./import-vins";
import type { PriceTier } from "./price-tiers";

export const YOACTIV_ORIGIN = "https://www.yoactiv.com";
export const DNA_LIST_URL = `${YOACTIV_ORIGIN}/eventplugin.aspx?Apikey=ZL0C5CwgOJzo38yELwSW%2Fg%3D%3D`;
export const DNA_DETAIL_URL = `${YOACTIV_ORIGIN}/autofill.asmx/Vieweventdet`;

export type DnaEvent = { id: string; slug: string; name: string; url: string; year: number; month: number };

const MONTHS = ["jan", "feb", "mar", "apr", "may", "jun", "jul", "aug", "sep", "oct", "nov", "dec"];
const monthOf = (s: string) => MONTHS.indexOf(s.slice(0, 3).toLowerCase());
const pad = (n: number) => String(n).padStart(2, "0");

const decode = (s: string) =>
  s.replace(/&nbsp;/g, " ").replace(/&amp;/g, "&").replace(/&#39;|&#039;|&apos;/g, "'").replace(/&quot;/g, '"')
    .replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(Number(n)));
const text = (html: string) => decode(html.replace(/<[^>]+>/g, " ")).replace(/\s+/g, " ").trim();

/** True when the page is YoActiv's event list (even an empty one); false for an error page. */
export function isDnaList(html: string): boolean {
  return /id="lblData"/.test(html);
}

/** The events on the list page, with the year and month they start in. */
export function parseDnaList(html: string): DnaEvent[] {
  const out: DnaEvent[] = [];
  const seen = new Set<string>();
  for (const card of html.split(/<div class='prof event-box'>/).slice(1)) {
    const link = card.match(/href='\/Event\/([a-z0-9_.-]{1,120})\/(\d{1,8})\/0'/i);
    const when = card.match(/(\d{1,2})-([A-Za-z]{3})-(\d{4})\s+To/);
    if (!link || !when || seen.has(link[2])) continue;
    const month = monthOf(when[2]);
    if (month < 0) continue;
    seen.add(link[2]);
    out.push({
      id: link[2],
      slug: link[1],
      name: text(card.match(/<h5>([\s\S]*?)<\/h5>/)?.[1] ?? ""),
      url: `${YOACTIV_ORIGIN}/Event/${link[1]}/${link[2]}/0`,
      year: Number(when[3]),
      month,
    });
  }
  return out;
}

/** "05:00 PM - 07:00 PM" → [start, end] in minutes after midnight. */
export function readSlot(v: string): [number, number] | null {
  const m = v.match(/(\d{1,2}):(\d{2})\s*([AP])M\s*-\s*(\d{1,2}):(\d{2})\s*([AP])M/i);
  if (!m) return null;
  const at = (h: string, min: string, ap: string) => ((Number(h) % 12) + (ap.toUpperCase() === "P" ? 12 : 0)) * 60 + Number(min);
  const start = at(m[1], m[2], m[3]), end = at(m[4], m[5], m[6]);
  return end === start ? null : [start, end];
}

/**
 * The artist: "Dance Workshop with Harsh Kumar" in the description, else the event name before "_" or "Workshop":
 * "Harsh Kumar_ 13th Dec Workshop" → "Harsh Kumar", "Jeevitha Workshop_ 20th Dec" → "Jeevitha".
 */
export function artistOf(name: string, desc: string): string {
  const said = text(desc).match(/workshop with ([A-Za-z][A-Za-z .'&-]{1,50}?)(?:\s+(?:date|on|-|–|\d)|$)/i)?.[1];
  if (said) return said.trim();
  const head = name.split("_")[0].replace(/\b(dance\s+)?workshops?\b/gi, "").replace(/\s+/g, " ").trim();
  return head || name.trim() || "DNA";
}

/** The early-bird single-class price from the description ("First 10 - 900/- + 28 convenience fees" → 900). */
export function priceOf(desc: string, fee: unknown): number | null {
  const t = text(desc);
  const m = t.match(/(\d{3,5})\s*(?:\/-)?\s*\+\s*\d+\s*convenience/i) ?? t.match(/(?:first|single)[^0-9]{0,30}(\d{3,5})/i);
  if (m) return Number(m[1]);
  const f = Number(fee);
  return Number.isFinite(f) && f > 0 ? Math.round(f) : null;
}

/**
 * DNA's price tiers from the description, one line each: "First 10 - 900/- + 28 convenience fees", "Next 10 - 950/-",
 * "After that - 1000/- + 32 convenience fees". Combo lines ("Both class combo - 1600/-") are left out. With a first
 * tier and a later price: the tiers (spots counted in total) and the regular price; otherwise null.
 */
export function tiersOf(desc: string): { tiers: PriceTier[]; regular: number } | null {
  const lines = desc.split(/<\/div>|<br\s*\/?>|<\/p>|\n/i).map(text).filter(Boolean);
  const tiers: PriceTier[] = [];
  let regular: number | null = null;
  let total = 0;
  for (const l of lines) {
    if (/combo|both|all\s+class|\d\s*classes/i.test(l)) continue;
    const step = l.match(/^(first|next)\s*(\d{1,3})\s*(?:spots?|seats?|people|students)?\s*[-–:]?\s*(?:₹|rs\.?\s*)?(\d{3,5})/i);
    if (step) {
      total = (step[1].toLowerCase() === "first" ? 0 : total) + Number(step[2]);
      tiers.push({ label: tiers.length ? `Phase ${tiers.length + 1}` : "Early bird", price_inr: Number(step[3]), seats: total });
      continue;
    }
    const after = l.match(/^(?:after\s+that|after|then|regular|on\s*(?:the\s*)?spot)\b[^0-9]{0,20}(\d{3,5})/i);
    if (after && tiers.length && regular == null) regular = Number(after[1]);
  }
  return tiers.length && regular != null && regular !== tiers[tiers.length - 1].price_inr ? { tiers, regular } : null;
}

/** The classes of one event, from its Vieweventdet JSON. */
export function parseDnaEvent(json: unknown, ev: DnaEvent): ImportSession[] {
  const r = (json as { Result?: Record<string, unknown>[] })?.Result?.[0];
  if (!r) return [];
  const name = String(r.evntname ?? ev.name);
  const desc = String(r.desc ?? "");
  const artist = artistOf(name, desc);
  const tiered = tiersOf(desc);
  // With tiers the listing's price is the regular one and the card shows the early bird; else the one price found.
  const price = tiered ? tiered.regular : priceOf(desc, r.fee);
  const img = String(r.img ?? "");
  const poster = /^https:\/\/cdn\.yoactiv\.com\/[^\s"'()<>\\]{3,400}$/i.test(img) && !/evdeft/i.test(img) ? img : null;
  const out: ImportSession[] = [];
  for (const s of Array.isArray(r.session) ? (r.session as Record<string, unknown>[]) : []) {
    const d = String(s.sedte ?? "").match(/^(\d{1,2})\s+([A-Za-z]{3,9})/);
    const slot = readSlot(String(s.stime ?? ""));
    if (!d || !slot) continue;
    const month = monthOf(d[2]);
    if (month < 0) continue;
    // The list gives the year the event starts in; a class in an earlier month is in the next year (Dec → Jan).
    const year = ev.year + (month < ev.month ? 1 : 0);
    const startsAt = new Date(`${year}-${pad(month + 1)}-${pad(Number(d[1]))}T${pad(Math.floor(slot[0] / 60))}:${pad(slot[0] % 60)}:00+05:30`);
    if (Number.isNaN(startsAt.getTime())) continue;
    let mins = slot[1] - slot[0];
    if (mins < 0) mins += 24 * 60;
    const song = text(String(s.sename ?? "")) || "TBA";
    out.push({
      key: `dna:${ev.id}:${startsAt.toISOString().slice(0, 16)}`,
      artist: artist.slice(0, 120),
      song: song.slice(0, 160),
      starts_at: startsAt.toISOString(),
      duration_minutes: Math.max(30, Math.min(600, mins)),
      price_inr: price,
      price_tiers: tiered ? tiered.tiers : null,
      url: ev.url,
      poster_url: poster,
    });
  }
  return out;
}
