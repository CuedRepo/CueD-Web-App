import { NextResponse } from "next/server";
import { ok, preflight, requireArtist } from "@/lib/api";
import { getArtistWorkshops } from "@/lib/artist-dashboard-server";

export const OPTIONS = preflight;
export const dynamic = "force-dynamic";

/**
 * GET /api/v1/artist/workshops — the live workshops linked to the signed-in artist at any studio, soonest first:
 * id, title, song, starts_at, duration_minutes, price_inr, capacity, seats_filled, status, poster_url, studio, hall,
 * interested, and `past` (ended).
 */
export async function GET(req: Request) {
  const c = await requireArtist(req);
  if (c instanceof NextResponse) return c;
  const now = Date.now();
  const list = await getArtistWorkshops(c.db, c.artistId);
  return ok({ data: list.map((w) => ({ ...w, past: Date.parse(w.starts_at) + w.duration_minutes * 60_000 <= now })) });
}
