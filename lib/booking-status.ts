// Booking status that follows the clock (round 3, item D). The one place that works out, from a workshop's start
// time, duration and spots, whether it can be booked, is on now, is full, is over or should be removed.
// Pure and safe to import anywhere (cards, server, API). All days are Bengaluru days (Asia/Kolkata).
import { addDays, istDay } from "./format";

/**
 * open     before the start, spots left: Book
 * on_now   started, not ended, spots left: still bookable ("Book · on now")
 * full     no spots left, any time before the end
 * over     ended, until midnight (Bengaluru) that night: "Class is over"
 * removed  from that midnight: no longer listed for dancers
 */
export type BookingState = "open" | "on_now" | "full" | "over" | "removed";

export type Timed = { starts_at: string; duration_minutes: number | null };
export type TimedSeats = Timed & { capacity: number | null; seats_filled: number };

const MINUTE = 60_000;

/** When the class ends (ISO). A missing duration counts as zero minutes. */
export function endsAt(w: Timed): string {
  return new Date(Date.parse(w.starts_at) + Math.max(0, w.duration_minutes ?? 0) * MINUTE).toISOString();
}

/**
 * When dancer-facing pages stop listing the class (ISO): the first Bengaluru midnight after it ends.
 * A class on 2 Dec, 5 to 7 pm goes at 00:00 on 3 Dec. One that runs past midnight (11 pm to 1 am on 3 Dec)
 * goes at 00:00 on 4 Dec, and one ending exactly at midnight stays as "over" until the next midnight.
 */
export function removeAt(w: Timed): string {
  return new Date(`${addDays(istDay(endsAt(w)), 1)}T00:00:00+05:30`).toISOString();
}

/** No spots left. A workshop with no capacity set is never full (the server's rule too). */
export const isFull = (w: { capacity: number | null; seats_filled: number }) => !!w.capacity && w.seats_filled >= w.capacity;

export function bookingState(w: TimedSeats, now: number = Date.now()): BookingState {
  if (now >= Date.parse(removeAt(w))) return "removed";
  if (now >= Date.parse(endsAt(w))) return "over";
  if (isFull(w)) return "full";
  if (now >= Date.parse(w.starts_at)) return "on_now";
  return "open";
}

/** Bookings are taken until the class ends (also while it's on), unless it's full. */
export const isBookable = (s: BookingState) => s === "open" || s === "on_now";

/** Adds `booking_state` and `ends_at` to each workshop (for pages and the API). */
export function withBookingState<T extends TimedSeats>(list: T[], now: number = Date.now()): (T & { booking_state: BookingState; ends_at: string })[] {
  return list.map((w) => ({ ...w, booking_state: bookingState(w, now), ends_at: endsAt(w) }));
}

/** Drops workshops that dancers no longer see (from the midnight after they end). */
export function listedForDancers<T extends TimedSeats>(list: T[], now: number = Date.now()): T[] {
  return list.filter((w) => bookingState(w, now) !== "removed");
}

/** How far back to query so every workshop that is still listed is found; the exact rule is then applied in code. */
export const LISTING_LOOKBACK_HOURS = 36;

/** Status pill for the studio dashboard and /admin: Live, On now, Full, Over, or Hidden for hidden listings. */
export function statusPill(w: TimedSeats & { status?: string }, now: number = Date.now()): { label: string; tone: "live" | "trend" | "due" | "off" } {
  if (w.status && w.status !== "approved") return { label: "Hidden", tone: "off" };
  switch (bookingState(w, now)) {
    case "on_now": return { label: "On now", tone: "trend" };
    case "full": return { label: "Full", tone: "due" };
    case "over":
    case "removed": return { label: "Over", tone: "off" };
    default: return { label: "Live", tone: "live" };
  }
}

/**
 * Where "Contact the studio" goes on a full workshop: WhatsApp with a short message, else a phone call,
 * else the studio's page.
 */
export function fullContact(studio: { slug: string; name: string; whatsapp?: string | null; phone?: string | null }, artist: string): { href: string; external: boolean } {
  if (studio.whatsapp && /^[0-9]{10,15}$/.test(studio.whatsapp)) {
    const msg = `Hi ${studio.name}, I saw ${artist}'s workshop on cueD. It shows full. Is on-spot entry available?`;
    return { href: `https://wa.me/${studio.whatsapp}?text=${encodeURIComponent(msg)}`, external: true };
  }
  if (studio.phone && /^\+?[0-9]{8,15}$/.test(studio.phone)) return { href: `tel:${studio.phone}`, external: false };
  return { href: `/studios/${studio.slug}`, external: false };
}
