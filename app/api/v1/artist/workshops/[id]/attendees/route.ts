import { NextResponse } from "next/server";
import { fail, ok, preflight, requireArtist } from "@/lib/api";
import { getArtistAttendees } from "@/lib/artist-dashboard-server";

export const OPTIONS = preflight;
export const dynamic = "force-dynamic";

/**
 * GET /api/v1/artist/workshops/{id}/attendees — who's booked on cueD for one of the artist's workshops:
 * { checked_in, total, data: [{ name, checked_in }] }. Names only: no phones, emails, ages, amounts or ticket codes.
 * 404 for a workshop that isn't linked to the artist.
 */
export async function GET(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const c = await requireArtist(req);
  if (c instanceof NextResponse) return c;
  const people = await getArtistAttendees(c.db, (await params).id);
  if (!people) return fail(404, "not_found", "That workshop isn't linked to you.");
  return ok({ checked_in: people.filter((p) => p.checked_in).length, total: people.length, data: people });
}
