import { NextResponse } from "next/server";
import { ok, preflight, requireStudio } from "@/lib/api";
import { getStudioEarnings } from "@/lib/earnings";
import { testBookingsAllowed } from "@/lib/bookings";

export const OPTIONS = preflight;
export const dynamic = "force-dynamic";

/**
 * GET /api/v1/studio/earnings?workshop_id= — artist vs studio earnings for this studio (all workshops, or one).
 * Private to the studio. Money is the workshop price after coupons (bookings.amount_inr), never the dancer's fee.
 */
export async function GET(req: Request) {
  const c = await requireStudio(req);
  if (c instanceof NextResponse) return c;
  const wid = new URL(req.url).searchParams.get("workshop_id") ?? undefined;
  const e = await getStudioEarnings(c.db, c.studioId, testBookingsAllowed, wid);
  return ok({
    data: {
      total_inr: e.totalInr,
      paid_online_inr: e.onlineInr,
      pay_at_studio_inr: e.atStudioInr,
      artist_inr: e.artistInr,
      studio_inr: e.studioInr,
      artist_percent: e.artistPercent,
      default_artist_share_percent: e.defaultShare,
      workshop_artist_share_percent: wid ? e.workshopShare ?? e.defaultShare : null,
      by_artist: e.byArtist.map((a) => ({ name: a.name, artist_inr: a.artistInr, total_inr: a.totalInr, bookings: a.bookings })),
    },
  });
}
