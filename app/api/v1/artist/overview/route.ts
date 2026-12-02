import { NextResponse } from "next/server";
import { ok, preflight, requireArtist } from "@/lib/api";
import { getArtistOverview } from "@/lib/artist-dashboard-server";

export const OPTIONS = preflight;
export const dynamic = "force-dynamic";

/**
 * GET /api/v1/artist/overview — { upcoming, seats_filled, seats_total, interested, pending_requests,
 * estimated_share_inr } for the signed-in artist. The share is an estimate (each workshop's artist split of its cueD
 * bookings and the spots the studio filled itself); the studio settles it.
 */
export async function GET(req: Request) {
  const c = await requireArtist(req);
  if (c instanceof NextResponse) return c;
  const { counts, estimate } = await getArtistOverview(c.db, c.artistId);
  return ok({
    data: {
      upcoming: counts.upcoming, seats_filled: counts.seatsFilled, seats_total: counts.seatsTotal, interested: counts.interested,
      pending_requests: counts.pendingRequests, estimated_share_inr: estimate.artistInr, estimated_total_inr: estimate.totalInr,
    },
  });
}
