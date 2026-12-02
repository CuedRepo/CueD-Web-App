import { NextResponse } from "next/server";
import { fail, ok, preflight, requireStudio } from "@/lib/api";
import { getArtistProfileForStudio } from "@/lib/artist-dashboard-server";
import { artistJson } from "@/lib/artists";

export const OPTIONS = preflight;
export const dynamic = "force-dynamic";

/**
 * GET /api/v1/studio/artists/{code} — an artist's profile for studios, by cueD ID: the artist, `contacts` (phone,
 * whatsapp, bio, showreel_url, experience) and `recent` workshops on cueD at any studio. 404 if unknown or suspended.
 */
export async function GET(req: Request, { params }: { params: Promise<{ code: string }> }) {
  const c = await requireStudio(req);
  if (c instanceof NextResponse) return c;
  const p = await getArtistProfileForStudio(c.db, (await params).code);
  if (!p) return fail(404, "not_found", "No artist on cueD with that ID.");
  return ok({ data: { artist: artistJson(p.artist), contacts: p.contacts, recent: p.recent } });
}
