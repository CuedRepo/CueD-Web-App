// The extra rows on the home page (components/WorkshopBrowser): Live now, Trending (top 5 by bookings) and Near you.
// Pure functions, unit-tested in home-rows.test.ts.

import { endsAt } from "./booking-status";
import { distanceKm } from "./studio-search";

type Timed = { starts_at: string; duration_minutes: number | null };

/** Started and not yet ended, full or not. */
export function isLive(w: Timed, now: number = Date.now()): boolean {
  return now >= Date.parse(w.starts_at) && now < Date.parse(endsAt(w));
}

/** Workshops happening right now, the one ending soonest first. */
export function liveNow<T extends Timed>(list: T[], now: number = Date.now()): T[] {
  return list.filter((w) => isLive(w, now)).sort((a, b) => endsAt(a).localeCompare(endsAt(b)));
}

type Rankable = Timed & { seats_filled: number; interested: number; trending: boolean };

/**
 * The Trending row: up to 5 workshops that haven't ended, most booked first, then most interested, then soonest.
 * Only workshops with at least one booking, one heart or the trending flag count, so an empty week shows no row.
 */
export function topTrending<T extends Rankable>(list: T[], now: number = Date.now(), n = 5): T[] {
  return list
    .filter((w) => now < Date.parse(endsAt(w)) && (w.seats_filled > 0 || w.interested > 0 || w.trending))
    .sort((a, b) => b.seats_filled - a.seats_filled || b.interested - a.interested || a.starts_at.localeCompare(b.starts_at))
    .slice(0, n);
}

export const NEAR_KM = 10;

/**
 * Near you: workshops that haven't ended at studios with a map pin, nearest studio first, then soonest. Those within
 * NEAR_KM when there are any; otherwise the nearest ones anyway, so the row is never empty for someone farther out.
 */
export function nearYou<T extends Timed & { studio: { slug: string } }>(
  list: T[], studios: { slug: string; lat: number | null; lng: number | null }[], here: { lat: number; lng: number }, now: number = Date.now(), n = 10,
): { items: (T & { km: number })[]; within: boolean } {
  const pin = new Map(studios.filter((s) => s.lat != null && s.lng != null).map((s) => [s.slug, { lat: s.lat!, lng: s.lng! }]));
  const all = list
    .filter((w) => now < Date.parse(endsAt(w)) && pin.has(w.studio.slug))
    .map((w) => ({ ...w, km: distanceKm(here, pin.get(w.studio.slug)!) }))
    .sort((a, b) => a.km - b.km || a.starts_at.localeCompare(b.starts_at));
  const close = all.filter((w) => w.km <= NEAR_KM);
  return close.length > 0 ? { items: close.slice(0, n), within: true } : { items: all.slice(0, n), within: false };
}
