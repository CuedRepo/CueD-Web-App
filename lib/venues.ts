// Studio halls (part B): weekly hours, blocked times and the free windows artists see. Pure functions only, so the
// dashboard, the API and the unit tests share one set of rules. All times a person sees are Bengaluru time (IST).
import { addDays, istDay } from "./format";

export const WEEKDAYS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"] as const;
export const WEEKDAY_NAMES = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"] as const;
export const HALL_MAX = 10;
export const MIN_WINDOW_MINUTES = 60;
const STEP = 30;
const MIN = 60_000;
const IST_OFFSET = 330 * MIN;

/** One open range on a weekday: weekday 0 = Monday ... 6 = Sunday; "HH:MM" local times; closes may be "24:00". */
export type HallHours = { weekday: number; opens: string; closes: string };
/** A busy stretch (workshop, block, request) as instants. hall_id null = a workshop at the studio with no hall named. */
export type Busy = { starts_at: string; ends_at: string; hall_id?: string | null; studio_id?: string };
export type Hall = { id: string; studio_id: string };
export type Window = { start: string; end: string; minutes: number };
export type DayWindows = { day: string; weekday: number; windows: Window[] };

/** Weekday of a YYYY-MM-DD, Monday = 0 (matches weekStart in lib/format.ts). */
export const weekdayOf = (day: string) => (new Date(day + "T00:00:00Z").getUTCDay() + 6) % 7;

/** "10:30" -> 630 minutes. Accepts "HH:MM" or "HH:MM:SS" (as Postgres returns times). null if not a clock time. */
export function toMinutes(t: string): number | null {
  const m = /^(\d{1,2}):(\d{2})(?::00)?$/.exec(String(t ?? "").trim());
  if (!m) return null;
  const h = Number(m[1]), mm = Number(m[2]);
  if (mm > 59 || h > 24 || (h === 24 && mm !== 0)) return null;
  return h * 60 + mm;
}
export const fromMinutes = (n: number) => `${String(Math.floor(n / 60)).padStart(2, "0")}:${String(n % 60).padStart(2, "0")}`;

/** "10:00" -> "10 AM", "13:30" -> "1:30 PM", "24:00" -> "12 AM" (midnight). */
export function fmtClock(t: string | number): string {
  const n = typeof t === "number" ? t : toMinutes(t) ?? 0;
  const h = Math.floor(n / 60) % 24, m = n % 60;
  return `${((h + 11) % 12) + 1}${m ? ":" + String(m).padStart(2, "0") : ""} ${h < 12 ? "AM" : "PM"}`;
}

/** Every half hour from 00:00 to 24:00, for the hours editor. */
export const HALF_HOURS = Array.from({ length: 49 }, (_, i) => fromMinutes(i * STEP));

/**
 * Checks and tidies a whole week of open ranges: weekday 0–6, 30-minute steps, closes after opens, no overlaps on the
 * same day (touching is fine). Returns the ranges sorted, or the first problem in plain words.
 */
export function validateWeek(raw: unknown): { data: HallHours[] } | { error: string } {
  if (!Array.isArray(raw)) return { error: "Send the week as a list of { weekday, opens, closes }." };
  if (raw.length > 7 * 6) return { error: "That's too many ranges. Keep it to six a day." };
  const out: HallHours[] = [];
  for (const r of raw as Record<string, unknown>[]) {
    const weekday = Number(r?.weekday);
    if (!Number.isInteger(weekday) || weekday < 0 || weekday > 6) return { error: "weekday must be 0 (Monday) to 6 (Sunday)." };
    const o = toMinutes(String(r.opens ?? "")), c = toMinutes(String(r.closes ?? ""));
    const day = WEEKDAY_NAMES[weekday];
    if (o == null || c == null) return { error: `${day}: times look like 10:00 or 18:30.` };
    if (o % STEP || c % STEP) return { error: `${day}: use 30-minute steps (like 10:00 or 10:30).` };
    if (c <= o) return { error: `${day}: closing time must be after opening time.` };
    out.push({ weekday, opens: fromMinutes(o), closes: fromMinutes(c) });
  }
  out.sort((a, b) => a.weekday - b.weekday || a.opens.localeCompare(b.opens));
  for (let i = 1; i < out.length; i++) {
    const a = out[i - 1], b = out[i];
    if (a.weekday === b.weekday && toMinutes(b.opens)! < toMinutes(a.closes)!) {
      return { error: `${WEEKDAY_NAMES[b.weekday]}: ${fmtClock(a.opens)}–${fmtClock(a.closes)} and ${fmtClock(b.opens)}–${fmtClock(b.closes)} overlap.` };
    }
  }
  return { data: out };
}

/** Monday's ranges copied to Tuesday–Friday (weekends untouched). The "Copy Monday to all weekdays" button. */
export function copyMondayToWeekdays(week: HallHours[]): HallHours[] {
  const mon = week.filter((h) => h.weekday === 0);
  const keep = week.filter((h) => h.weekday === 0 || h.weekday >= 5);
  return [...keep, ...[1, 2, 3, 4].flatMap((d) => mon.map((h) => ({ ...h, weekday: d })))]
    .sort((a, b) => a.weekday - b.weekday || a.opens.localeCompare(b.opens));
}

/** The instant of a Bengaluru clock time on a day: ("2026-12-12", 600) -> 2026-12-12T04:30:00Z. 1440 = next midnight. */
export const istInstant = (day: string, minutes: number) => Date.parse(`${day}T00:00:00+05:30`) + minutes * MIN;

/**
 * A blocked time from what a studio typed: a date alone blocks the whole day (midnight to midnight, IST); with from and
 * to it blocks those hours. Or ISO starts_at / ends_at from the API.
 */
export function parseBlock(raw: Record<string, unknown>): { data: { starts_at: string; ends_at: string; reason: string | null } } | { error: string } {
  const reason = String(raw.reason ?? "").trim().slice(0, 120) || null;
  let start: number, end: number;
  if (raw.starts_at || raw.ends_at) {
    start = Date.parse(String(raw.starts_at ?? ""));
    end = Date.parse(String(raw.ends_at ?? ""));
    if (Number.isNaN(start) || Number.isNaN(end)) return { error: "Send starts_at and ends_at as dates with times." };
  } else {
    const day = String(raw.date ?? "").trim();
    if (!/^\d{4}-\d{2}-\d{2}$/.test(day) || Number.isNaN(Date.parse(day))) return { error: "Pick a date." };
    const f = String(raw.from ?? "").trim(), t = String(raw.to ?? "").trim();
    if (!f && !t) {
      start = istInstant(day, 0);
      end = istInstant(day, 1440);
    } else {
      const fm = toMinutes(f), tm = toMinutes(t);
      if (fm == null || tm == null) return { error: "Give both a from and a to time, or leave both empty for the whole day." };
      start = istInstant(day, fm);
      end = istInstant(day, tm);
    }
  }
  if (end <= start) return { error: "The end must be after the start." };
  if (end - start > 62 * 86_400_000) return { error: "Block at most two months at a time." };
  return { data: { starts_at: new Date(start).toISOString(), ends_at: new Date(end).toISOString(), reason } };
}

/** True for a block that covers a whole Bengaluru day (or several). */
export function isWholeDays(b: { starts_at: string; ends_at: string }) {
  const s = Date.parse(b.starts_at), e = Date.parse(b.ends_at);
  return (s + IST_OFFSET) % 86_400_000 === 0 && (e + IST_OFFSET) % 86_400_000 === 0;
}

type Span = [number, number];

/** Sorted, merged spans (touching ones join). */
function merge(spans: Span[]): Span[] {
  const s = spans.filter(([a, b]) => b > a).sort((x, y) => x[0] - y[0]);
  const out: Span[] = [];
  for (const sp of s) {
    const last = out[out.length - 1];
    if (last && sp[0] <= last[1]) last[1] = Math.max(last[1], sp[1]);
    else out.push([sp[0], sp[1]]);
  }
  return out;
}

/** `open` minus every busy span. */
function subtract(open: Span[], busy: Span[]): Span[] {
  let rest = open;
  for (const [bs, be] of merge(busy)) {
    rest = rest.flatMap(([s, e]): Span[] => (be <= s || bs >= e ? [[s, e]] : [...(bs > s ? [[s, bs] as Span] : []), ...(be < e ? [[be, e] as Span] : [])]));
  }
  return rest;
}

const STEP_MS = STEP * MIN;
const ceilStep = (t: number) => Math.ceil((t + IST_OFFSET) / STEP_MS) * STEP_MS - IST_OFFSET;
const floorStep = (t: number) => Math.floor((t + IST_OFFSET) / STEP_MS) * STEP_MS - IST_OFFSET;

/** Does this busy item take up this hall? Its own workshops, blocks and requests, and the studio's workshops with no hall. */
export const busyForHall = (hall: Hall, b: Busy) =>
  b.hall_id === hall.id || ((b.hall_id === null || b.hall_id === undefined) && b.studio_id === hall.studio_id);

/**
 * Free windows of one hall, per Bengaluru day from `fromDay` for `days` days: the open ranges of that weekday, minus
 * blocks and busy times (workshops in the hall; workshops at the studio with no hall, which count for every hall of
 * that studio; pending or accepted requests). Windows are trimmed to 30-minute steps, anything already started is cut
 * to the next half hour, and windows shorter than an hour are dropped. A day with no windows is still listed.
 */
export function freeWindows(hall: Hall, hours: HallHours[], blocks: Busy[], busy: Busy[], fromDay: string, days: number,
  opts: { now?: number; minMinutes?: number } = {}): DayWindows[] {
  const now = opts.now ?? Date.now();
  const minMs = (opts.minMinutes ?? MIN_WINDOW_MINUTES) * MIN;
  const taken: Span[] = [...blocks, ...busy.filter((b) => busyForHall(hall, b))]
    .map((b) => [Date.parse(b.starts_at), Date.parse(b.ends_at)] as Span)
    .filter(([a, b]) => !Number.isNaN(a) && !Number.isNaN(b));
  const out: DayWindows[] = [];
  for (let i = 0; i < Math.max(0, Math.min(days, 62)); i++) {
    const day = addDays(fromDay, i);
    const weekday = weekdayOf(day);
    const open = merge(hours.filter((h) => h.weekday === weekday).flatMap((h) => {
      const o = toMinutes(h.opens), c = toMinutes(h.closes);
      return o == null || c == null ? [] : [[istInstant(day, o), istInstant(day, c)] as Span];
    }));
    const windows = subtract(open, taken)
      .map(([s, e]) => [ceilStep(Math.max(s, now)), floorStep(e)] as Span)
      .filter(([s, e]) => e - s >= minMs)
      .map(([s, e]) => ({ start: new Date(s).toISOString(), end: new Date(e).toISOString(), minutes: (e - s) / MIN }));
    out.push({ day, weekday, windows });
  }
  return out;
}

/** "10 AM – 2 PM" for a window, in Bengaluru time. */
export function windowRange(w: { start: string; end: string }) {
  const m = (iso: string) => {
    const t = Date.parse(iso) + IST_OFFSET;
    return Math.round((t % 86_400_000) / MIN);
  };
  const endMin = m(w.end);
  // A window that runs to midnight ends at "12 AM".
  return `${fmtClock(m(w.start))} – ${fmtClock(endMin === 0 ? 1440 : endMin)}`;
}

/** Today in Bengaluru. */
export const todayIst = (now = Date.now()) => istDay(new Date(now));

/** The weekly hours in words, e.g. "Sat, Sun 10 AM–8 PM · Mon 6–10 PM", for hall cards. */
export function hoursSummary(hours: HallHours[]): string {
  const byDay = WEEKDAYS.map((_, d) => hours.filter((h) => h.weekday === d).map((h) => `${fmtClock(h.opens)}–${fmtClock(h.closes)}`).join(", "));
  const groups: { days: number[]; text: string }[] = [];
  byDay.forEach((text, d) => {
    if (!text) return;
    const g = groups.find((x) => x.text === text);
    if (g) g.days.push(d); else groups.push({ days: [d], text });
  });
  return groups.length ? groups.map((g) => `${g.days.map((d) => WEEKDAYS[d]).join(", ")} ${g.text}`).join(" · ") : "Closed every day";
}
