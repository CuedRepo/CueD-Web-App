// The artist dashboard (part E): pure sums, unit-tested in artist-dashboard.test.ts. The estimate reuses the studio
// dashboard's own earnings math (lib/earnings.ts), fed with per-workshop totals from artist_workshop_money().
import { offlineSpots, splitEarnings, type EarningBooking } from "./earnings";

/** One row of artist_workshop_money() (migration 0027): confirmed cueD bookings as totals, and the share that applies. */
export type WorkshopMoney = {
  workshop_id: string; artist_share_percent: number;
  paid_inr: number; at_studio_inr: number; paid_bookings: number; at_studio_bookings: number; cued_bookings: number;
};
export type ArtistWorkshop = {
  id: string; title: string; song: string | null; choreographer_name: string; starts_at: string; duration_minutes: number;
  price_inr: number | null; capacity: number | null; seats_filled: number; status: string; is_sample: boolean; poster_url: string | null;
  studio: { name: string; slug: string } | null; hall: { name: string } | null; interested: number;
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
  return { artistInr: e.artistInr, totalInr: e.totalInr, onlineInr: e.onlineInr, atStudioInr: e.atStudioInr, offlineInr: e.offlineInr };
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
