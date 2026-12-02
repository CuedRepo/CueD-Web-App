// Workshop requests (part D): an approved artist asks a studio to run a workshop with them in a free hall window.
// Pure rules, mirrored by send_artist_request() in migration 0026, so the page can explain a problem before sending.
import { istDay } from "./format";
import { busyForHall, toMinutes, weekdayOf, type Busy, type Hall, type HallHours } from "./venues";

export const MAX_PENDING = 5;
export const MAX_PENDING_PER_STUDIO = 2;
export const DURATIONS = [60, 90, 120, 150, 180, 210, 240, 270, 300, 330, 360];
export const DECLINE_PICKS = ["Hall not free then", "Fully booked that week", "Not the right fit right now"] as const;
const MIN = 60_000;
const IST_OFFSET = 330 * MIN;

export type RequestStatus = "pending" | "accepted" | "declined" | "withdrawn" | "expired";
export type ArtistRequest = {
  id: string; choreographer_id: string; studio_id: string; hall_id: string; starts_at: string; duration_minutes: number;
  song: string | null; suggested_price_inr: number | null; max_slots: number | null; note: string | null;
  status: RequestStatus; studio_reply: string | null; workshop_id: string | null; created_at: string; responded_at: string | null;
};
export type RequestInput = { hall_id: string; starts_at: string; duration_minutes: number; song: string | null; suggested_price_inr: number | null; max_slots: number | null; note: string | null };

/** A pending request whose start has passed counts as expired (no job marks it). */
export const effectiveStatus = (r: { status: RequestStatus; starts_at: string }, now = Date.now()): RequestStatus =>
  r.status === "pending" && Date.parse(r.starts_at) <= now ? "expired" : r.status;

export const STATUS_LABEL: Record<RequestStatus, [string, string]> = {
  pending: ["Pending", "trend"], accepted: ["Accepted", "live"], declined: ["Declined", "off"], withdrawn: ["Withdrawn", "off"], expired: ["Expired", "off"],
};

const str = (v: unknown) => (v == null ? "" : String(v).trim());
const whole = (v: unknown) => (str(v) === "" ? null : /^\d+$/.test(str(v)) ? Number(str(v)) : NaN);
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** Cleans a request from the Venues form or the API: starts_at (ISO) or date + time (IST), duration, and the extras. */
export function parseRequestInput(raw: Record<string, unknown>): { data: RequestInput } | { error: string } {
  const hall = str(raw.hall_id);
  if (!UUID.test(hall)) return { error: "Pick a hall." };
  const iso = raw.starts_at ? str(raw.starts_at) : `${str(raw.date)}T${str(raw.time) || "00:00"}:00+05:30`;
  const t = Date.parse(iso);
  if (Number.isNaN(t)) return { error: "Pick a start time." };
  const d = whole(raw.duration_minutes);
  if (d == null || Number.isNaN(d) || !DURATIONS.includes(d)) return { error: "Pick a length from 1 to 6 hours, in 30-minute steps." };
  const song = str(raw.song);
  if (song.length > 160) return { error: "Keep the song under 160 characters." };
  const price = whole(raw.suggested_price_inr);
  if (Number.isNaN(price)) return { error: "The suggested price is a whole number of rupees." };
  const slots = whole(raw.max_slots);
  if (Number.isNaN(slots) || (slots != null && (slots < 1 || slots > 500))) return { error: "Max slots is a number from 1 to 500." };
  const note = str(raw.note);
  if (note.length > 500) return { error: "Keep the note under 500 characters." };
  return { data: { hall_id: hall.toLowerCase(), starts_at: new Date(t).toISOString(), duration_minutes: d, song: song || null, suggested_price_inr: price, max_slots: slots, note: note || null } };
}

/**
 * Can this artist ask for this time? Future; on the hour or half past; fully inside one open range of that day;
 * not overlapping anything busy (blocks, workshops, other requests); within the limits; not a repeat.
 */
export function validateRequest(a: {
  hall: Hall & { active?: boolean }; hours: HallHours[]; busy: Busy[]; starts_at: string; duration_minutes: number; now?: number;
  /** This artist's pending, future requests. */
  mine: { studio_id: string; hall_id: string; starts_at: string; duration_minutes: number }[];
}): string | null {
  const now = a.now ?? Date.now();
  const start = Date.parse(a.starts_at);
  const end = start + a.duration_minutes * MIN;
  if (a.hall.active === false) return "That hall isn't taking requests.";
  if (Number.isNaN(start) || start <= now) return "Pick a time in the future.";
  if (!DURATIONS.includes(a.duration_minutes)) return "Pick a length from 1 to 6 hours, in 30-minute steps.";
  if (((start + IST_OFFSET) / MIN) % 30 !== 0) return "Start on the hour or half past.";
  const day = istDay(new Date(start));
  const startMin = Math.round((start - Date.parse(`${day}T00:00:00+05:30`)) / MIN);
  const endMin = startMin + a.duration_minutes;
  const inside = a.hours.some((h) => h.weekday === weekdayOf(day) && (toMinutes(h.opens) ?? 1e9) <= startMin && (toMinutes(h.closes) ?? -1) >= endMin);
  if (!inside) return "That time isn't inside the hall's open hours.";
  if (a.mine.some((r) => r.hall_id === a.hall.id && Date.parse(r.starts_at) === start && r.duration_minutes === a.duration_minutes)) return "You've already asked for this time.";
  const clash = a.busy.filter((b) => busyForHall(a.hall, b)).some((b) => Date.parse(b.starts_at) < end && Date.parse(b.ends_at) > start);
  if (clash) return "The hall isn't free then any more.";
  if (a.mine.length >= MAX_PENDING) return `You can have up to ${MAX_PENDING} requests waiting at a time.`;
  if (a.mine.filter((r) => r.studio_id === a.hall.studio_id).length >= MAX_PENDING_PER_STUDIO) return `You can have up to ${MAX_PENDING_PER_STUDIO} requests waiting with one studio.`;
  return null;
}

/** Plain words for the database's request rules (migration 0026). */
export function requestDbError(message: string | undefined): string {
  const m = message ?? "";
  const rules: [string, string][] = [
    ["not_an_artist", "Only approved artists can send requests."],
    ["hall_unavailable", "That hall isn't taking requests."],
    ["request_past", "Pick a time in the future."],
    ["request_duration", "Pick a length from 1 to 6 hours, in 30-minute steps."],
    ["request_step", "Start on the hour or half past."],
    ["request_hours", "That time isn't inside the hall's open hours."],
    ["request_busy", "The hall isn't free then any more. Pick another time."],
    ["request_studio_limit", `You can have up to ${MAX_PENDING_PER_STUDIO} requests waiting with one studio.`],
    ["request_limit", `You can have up to ${MAX_PENDING} requests waiting at a time.`],
    ["request_not_pending", "That request isn't waiting for an answer any more."],
    ["reply_required", "Add a short reason."],
    ["request_missing", "That request isn't one of yours."],
    ["request_workshop", "That workshop isn't this studio's."],
  ];
  return rules.find(([k]) => m.includes(k))?.[1] ?? "Couldn't do that. Try again.";
}

/** The decline reason from the form: typed text wins, else the quick pick. */
export const declineReason = (raw: Record<string, unknown>) => (str(raw.reply) || str(raw.reply_pick)).slice(0, 300);
