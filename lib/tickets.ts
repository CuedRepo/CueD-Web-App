// QR tickets (feature A): links, code checks and check-in wording. Safe to import anywhere.

export const SITE_URL = (process.env.NEXT_PUBLIC_SITE_URL ?? "https://www.getcued.in").replace(/\/$/, "");

/** Ticket codes: 10 characters, no 0/O/1/I. */
export const isTicketCode = (s: string) => /^[A-HJ-NP-Z2-9]{10}$/.test(s);
export const normalizeCode = (s: unknown) => String(s ?? "").trim().toUpperCase().replace(/[^A-Z0-9]/g, "");

/**
 * The ticket code in what a scanner or app sends: the QR's URL (https://www.getcued.in/t/{code}, with or without a
 * query or hash, any case) or the bare 10-character code. Null when it isn't a cueD ticket.
 */
export function parseTicketCode(input: unknown): string | null {
  const s = String(input ?? "").trim();
  if (!s || s.length > 300) return null;
  const code = normalizeCode(/\/t\//i.test(s) ? s.split(/\/t\//i).pop()?.split(/[/?#]/)[0] : s);
  return isTicketCode(code) ? code : null;
}

export const ticketUrl = (code: string) => `${SITE_URL}/t/${code}`;
export const ticketQrUrl = (code: string) => `${SITE_URL}/t/${code}/qr.png`;

/** Code shown on the sample ticket (sample listings never create real bookings). */
export const SAMPLE_TICKET_CODE = "SAMPLE2345";

export type CheckInStatus = "ok" | "already_checked_in" | "not_your_studio" | "not_confirmed" | "too_early" | "too_late" | "not_found";

/** Doors: check-in opens this many hours before the workshop starts (the database enforces the same rule, migration 0018). */
export const CHECK_IN_OPENS_HOURS = 4;
export const checkInOpensAt = (startsAt: string) => new Date(Date.parse(startsAt) - CHECK_IN_OPENS_HOURS * 3600_000).toISOString();
export const checkInOpen = (startsAt: string, now: number = Date.now()) => now >= Date.parse(checkInOpensAt(startsAt));
/** Check-in closes when the workshop ends (start + length); migration 0029 enforces the same in the database. */
export const checkInClosed = (w: { starts_at: string; duration_minutes?: number | null }, now: number = Date.now()) =>
  now >= Date.parse(w.starts_at) + Math.max(0, w.duration_minutes ?? 0) * 60_000;
export type CheckInResult = { status: CheckInStatus; booking_id: string | null; name: string | null; workshop_id: string | null; checked_in_at: string | null };

/** "7:02 PM" in Bengaluru time. */
export const istTime = (iso: string) =>
  new Date(iso).toLocaleTimeString("en-IN", { timeZone: "Asia/Kolkata", hour: "numeric", minute: "2-digit", hour12: true }).toUpperCase();

/** "Sat, 5 Dec · 12:00 PM" in Bengaluru time. */
export const istWhen = (iso: string) =>
  `${new Date(iso).toLocaleDateString("en-IN", { timeZone: "Asia/Kolkata", weekday: "short", day: "numeric", month: "short" })} · ${istTime(iso)}`;

export function checkInMessage(r: Pick<CheckInResult, "status" | "name" | "checked_in_at">, undo = false): string {
  const who = r.name?.split(" ")[0] ?? "Dancer";
  switch (r.status) {
    case "ok": return undo ? `Check-in undone for ${who}.` : `${who} is checked in.`;
    case "already_checked_in": return `Already checked in at ${r.checked_in_at ? istTime(r.checked_in_at) : "an earlier time"}.`;
    case "not_your_studio": return "This ticket is for another studio's workshop.";
    case "not_confirmed": return "This booking isn't confirmed (not paid), so it can't be checked in.";
    case "too_early": return `Too early: check-in opens ${CHECK_IN_OPENS_HOURS} hours before the workshop starts.`;
    case "too_late": return "This workshop is over, so check-in is closed.";
    default: return "No ticket with that code.";
  }
}
