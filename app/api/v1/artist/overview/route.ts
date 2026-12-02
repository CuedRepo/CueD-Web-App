import { NextResponse } from "next/server";
import { ok, preflight, requireArtist } from "@/lib/api";
import { getArtistOverview } from "@/lib/artist-dashboard-server";

export const OPTIONS = preflight;
export const dynamic = "force-dynamic";

/**
 * GET /api/v1/artist/overview — { upcoming, seats_filled, seats_total, interested, pending_requests,
 * estimated_share_inr } for the signed-in artist. The share is an estimate (each workshop's artist split of its cueD
 * bookings and the spots the studio filled itself); the studio settles it.
 * `charts` (additive): upcoming fill, weekly share (12 weeks), share by studio, past turnout and the top 5 songs.
 */
export async function GET(req: Request) {
  const c = await requireArtist(req);
  if (c instanceof NextResponse) return c;
  const { counts, estimate, charts } = await getArtistOverview(c.db, c.artistId);
  return ok({
    data: {
      upcoming: counts.upcoming, seats_filled: counts.seatsFilled, seats_total: counts.seatsTotal, interested: counts.interested,
      pending_requests: counts.pendingRequests, estimated_share_inr: estimate.artistInr, estimated_total_inr: estimate.totalInr,
      charts: {
        upcoming_fill: charts.upcoming.map((r) => ({ workshop_id: r.id, starts_at: r.when, song: r.name, filled: r.filled, capacity: r.capacity })),
        weekly_share: charts.weekly.map((w) => ({ week: w.week, share_inr: w.inr, bookings: w.bookings })),
        share_by_studio: charts.byStudio.map((r) => ({ studio: r.name, share_inr: r.artistInr, total_inr: r.totalInr, spots: r.bookings })),
        past_turnout: charts.turnout.map((r) => ({ workshop_id: r.id, starts_at: r.when, song: r.name, filled: r.filled, capacity: r.capacity })),
        top_songs: charts.topSongs.map((s) => ({ song: s.song, times: s.times, best: s.best, best_capacity: s.bestCapacity, avg_fill_percent: s.avgFillPercent, last: s.last, studios: s.studios })),
      },
    },
  });
}
