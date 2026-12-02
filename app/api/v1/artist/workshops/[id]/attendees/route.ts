import { NextResponse } from "next/server";
import { fail, ok, preflight, requireArtist } from "@/lib/api";
import { getArtistAttendees, getArtistWorkshops, getWorkshopRegistrations } from "@/lib/artist-dashboard-server";

export const OPTIONS = preflight;
export const dynamic = "force-dynamic";

/**
 * GET /api/v1/artist/workshops/{id}/attendees — who's booked on cueD for one of the artist's workshops:
 * { checked_in, total, data: [{ name, checked_in }] }. Names only: no phones, emails, ages, amounts or ticket codes.
 * 404 for a workshop that isn't linked to the artist. `registrations` (additive): cumulative bookings per day.
 */
export async function GET(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const c = await requireArtist(req);
  if (c instanceof NextResponse) return c;
  const id = (await params).id;
  const people = await getArtistAttendees(c.db, id);
  if (!people) return fail(404, "not_found", "That workshop isn't linked to you.");
  const w = (await getArtistWorkshops(c.db, c.artistId)).find((x) => x.id === id);
  const registrations = w ? (await getWorkshopRegistrations(c.db, w)).map((p) => ({ day: p.day, total: p.total, added: p.added })) : [];
  return ok({ checked_in: people.filter((p) => p.checked_in).length, total: people.length, data: people, registrations });
}
