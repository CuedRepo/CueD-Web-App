// The artist dashboard (part E): pure sums, unit-tested in artist-dashboard.test.ts. The estimate reuses the studio
// dashboard's own earnings math (lib/earnings.ts), fed with per-workshop totals from artist_workshop_money().
import { offlineSpots, splitEarnings, type EarningBooking } from "./earnings";
import { weeklyRevenue, type RevenueWeek } from "./analytics";
import { registrationTimeline, type DayPoint } from "./studio-stats";
import { weekStart } from "./format";

/** One row of artist_workshop_money() (migration 0027): confirmed cueD bookings as totals, and the share that applies. */
export type WorkshopMoney = {
  workshop_id: string; artist_share_percent: number;
  paid_inr: number; at_studio_inr: number; paid_bookings: number; at_studio_bookings: number; cued_bookings: number;
};
export type ArtistWorkshop = {
  id: string; title: string; song: string | null; choreographer_name: string; starts_at: string; duration_minutes: number;
  price_inr: number | null; capacity: number | null; seats_filled: number; status: string; is_sample: boolean; poster_url: string | null;
  studio: { name: string; slug: string } | null; hall: { name: string } | null; interested: number;
  /** When the workshop was published (the registrations chart starts there). */
  created_at?: string | null;
};

/**
 * The artist's estimated share across their workshops: cueD bookings paid online (plus pay-at-studio ones while online
 * payment is off) and spots the studio filled by hand at the listed price, each workshop at its own artist share
 * (default 70%). The studio settles it; this is an estimate.
 */
export function artistEarningsEstimate(money: WorkshopMoney[], workshops: Pick<ArtistWorkshop, "id" | "choreographer_name" | "seats_filled" | "price_inr" | "is_sample">[], includeAtStudio: boolean) {
  const name = new Map(workshops.map((w) => [w.id, w.choreographer_name]));
  const share = new Map(money.map((m) => [m.workshop_id, m.artist_share_percent]));
  const rows: EarningBooking[] = money.flatMap((m) => [
    { workshop_id: m.workshop_id, amount_inr: Number(m.paid_inr), status: "paid", artist: name.get(m.workshop_id) ?? "" },
    { workshop_id: m.workshop_id, amount_inr: Number(m.at_studio_inr), status: "test", artist: name.get(m.workshop_id) ?? "" },
  ]).filter((r) => r.amount_inr > 0);
  const onCueD = new Map(money.map((m) => [m.workshop_id, m.cued_bookings]));
  const offline = offlineSpots(workshops.map((w) => ({ ...w, is_sample: w.is_sample })), onCueD);
  const e = splitEarnings(rows, (id) => share.get(id) ?? 70, includeAtStudio, offline);
  return { artistInr: e.artistInr, totalInr: e.totalInr, onlineInr: e.onlineInr, atStudioInr: e.atStudioInr, offlineInr: e.offlineInr, offlineSpots: e.offlineSpots };
}

/** The Overview cards: upcoming workshops, seats filled and interested across them, and pending requests. */
export function overviewCounts(workshops: Pick<ArtistWorkshop, "starts_at" | "duration_minutes" | "seats_filled" | "capacity" | "interested" | "status">[], pendingRequests: number, now = Date.now()) {
  const upcoming = workshops.filter((w) => w.status === "approved" && Date.parse(w.starts_at) + w.duration_minutes * 60_000 > now);
  return {
    upcoming: upcoming.length,
    seatsFilled: upcoming.reduce((n, w) => n + w.seats_filled, 0),
    seatsTotal: upcoming.every((w) => w.capacity != null) ? upcoming.reduce((n, w) => n + (w.capacity ?? 0), 0) : null,
    interested: upcoming.reduce((n, w) => n + w.interested, 0),
    pendingRequests,
  };
}

/* ---------- Charts ---------- */

/** One row of artist_booking_days() (migration 0028): a workshop's confirmed bookings on one Bengaluru day. */
export type BookingDay = { workshop_id: string; day: string; paid_inr: number; at_studio_inr: number; bookings: number };

type Charted = Pick<ArtistWorkshop, "id" | "title" | "song" | "choreographer_name" | "starts_at" | "duration_minutes" | "seats_filled" | "capacity" | "price_inr" | "is_sample" | "status" | "studio">;
const ended = (w: Pick<ArtistWorkshop, "starts_at" | "duration_minutes">, now: number) => Date.parse(w.starts_at) + w.duration_minutes * 60_000 <= now;
const songOf = (w: Pick<ArtistWorkshop, "song" | "title">) => (w.song || w.title).trim();

/** The artist's estimated share per studio (same sums as the Overview card), biggest first. */
export function earningsByStudio(money: WorkshopMoney[], workshops: Charted[], includeAtStudio: boolean) {
  const groups = new Map<string, Charted[]>();
  for (const w of workshops) {
    const k = w.studio?.name ?? "Unknown studio";
    groups.set(k, [...(groups.get(k) ?? []), w]);
  }
  return [...groups.entries()].map(([name, ws]) => {
    const ids = new Set(ws.map((w) => w.id));
    const e = artistEarningsEstimate(money.filter((m) => ids.has(m.workshop_id)), ws, includeAtStudio);
    const cued = new Map(money.map((m) => [m.workshop_id, m.cued_bookings]));
    const spots = ws.reduce((n, w) => n + Math.max(w.seats_filled, cued.get(w.id) ?? 0), 0);
    return { name, artistInr: e.artistInr, totalInr: e.totalInr, bookings: spots };
  }).filter((r) => r.totalInr > 0).sort((a, b) => b.artistInr - a.artistInr || a.name.localeCompare(b.name));
}

/** Turnout of the artist's past workshops, newest first: spots filled against capacity, labelled by song. */
export function pastTurnout(workshops: Charted[], now = Date.now(), limit = 10) {
  return workshops.filter((w) => w.status === "approved" && !w.is_sample && ended(w, now))
    .sort((a, b) => Date.parse(b.starts_at) - Date.parse(a.starts_at)).slice(0, limit)
    .map((w) => ({ id: w.id, when: w.starts_at, name: songOf(w), title: `${songOf(w)} at ${w.studio?.name ?? "a studio"}`, filled: w.seats_filled, capacity: w.capacity }));
}

export type TopSong = { song: string; times: number; best: number; bestCapacity: number | null; avgFillPercent: number | null; last: string; studios: string[] };

/**
 * The songs that drew the biggest turnout across the artist's past workshops (any studio), so they can run them again.
 * Ranked by the best turnout of a single workshop, then by how full they were on average; same song in any case counts
 * once. Sample workshops are left out.
 */
export function topSongs(workshops: Charted[], now = Date.now(), limit = 5): TopSong[] {
  const groups = new Map<string, Charted[]>();
  for (const w of workshops.filter((x) => x.status === "approved" && !x.is_sample && ended(x, now) && songOf(x))) {
    const k = songOf(w).toLowerCase().replace(/\s+/g, " ");
    groups.set(k, [...(groups.get(k) ?? []), w]);
  }
  return [...groups.values()].map((ws) => {
    const best = ws.reduce((a, b) => (b.seats_filled > a.seats_filled ? b : a));
    const withCap = ws.filter((w) => w.capacity);
    const cap = withCap.reduce((n, w) => n + (w.capacity ?? 0), 0);
    const latest = ws.reduce((a, b) => (b.starts_at > a.starts_at ? b : a));
    return {
      song: songOf(latest), times: ws.length, best: best.seats_filled, bestCapacity: best.capacity,
      avgFillPercent: cap ? Math.round((withCap.reduce((n, w) => n + Math.min(w.seats_filled, w.capacity ?? 0), 0) / cap) * 100) : null,
      last: latest.starts_at, studios: [...new Set(ws.map((w) => w.studio?.name).filter(Boolean) as string[])],
    };
  }).filter((s) => s.best > 0)
    .sort((a, b) => b.best - a.best || (b.avgFillPercent ?? 0) - (a.avgFillPercent ?? 0) || b.last.localeCompare(a.last))
    .slice(0, limit);
}

/**
 * The artist's estimated share of cueD bookings per week booked (Monday-start, Bengaluru dates), oldest first, ending
 * this week; empty weeks stay as zeros. Each day's money is taken at its workshop's artist share. Spots the studio
 * filled by hand have no date, so they aren't in this chart (they are in the totals).
 */
export function weeklyShare(days: BookingDay[], money: WorkshopMoney[], includeAtStudio: boolean, now: Date = new Date(), weeks = 12): RevenueWeek[] {
  const out = weeklyRevenue([], now, weeks);
  const byWeek = new Map(out.map((w) => [w.week, w]));
  const share = new Map(money.map((m) => [m.workshop_id, m.artist_share_percent]));
  for (const d of days) {
    const w = byWeek.get(weekStart(String(d.day).slice(0, 10)));
    if (!w) continue;
    const inr = Number(d.paid_inr) + (includeAtStudio ? Number(d.at_studio_inr) : 0);
    w.inr += Math.round((inr * (share.get(d.workshop_id) ?? 70)) / 100);
    w.bookings += includeAtStudio || Number(d.paid_inr) > 0 ? d.bookings : 0;
  }
  return out;
}

/** Cumulative registrations for one workshop from its daily totals (the same line the studio sees). */
export function registrationsFromDays(days: BookingDay[], workshop: { id: string; starts_at: string; created_at?: string | null }, now: Date = new Date()): DayPoint[] {
  const stamps = days.filter((d) => d.workshop_id === workshop.id)
    .flatMap((d) => Array.from({ length: d.bookings }, () => `${String(d.day).slice(0, 10)}T12:00:00+05:30`));
  return registrationTimeline(stamps, workshop.created_at ?? null, workshop.starts_at, now);
}
