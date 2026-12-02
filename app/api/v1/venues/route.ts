import { NextResponse } from "next/server";
import { fail, ok, preflight, requireArtist } from "@/lib/api";
import { listVenues } from "@/lib/requests-server";
import { addDays } from "@/lib/format";
import { todayIst } from "@/lib/venues";

export const OPTIONS = preflight;
export const dynamic = "force-dynamic";

/**
 * GET /api/v1/venues?from=YYYY-MM-DD&days=7&q= — approved artists: studios with their active halls (no private block
 * reasons) and each hall's free windows per Bengaluru day. `from` defaults to today, at most 4 weeks ahead; `days` 1–28.
 * Each hall also lists `requested`: this artist's own pending requests there.
 */
export async function GET(req: Request) {
  const c = await requireArtist(req);
  if (c instanceof NextResponse) return c;
  const p = new URL(req.url).searchParams;
  const today = todayIst();
  const from = p.get("from") ?? today;
  if (!/^\d{4}-\d{2}-\d{2}$/.test(from) || Number.isNaN(Date.parse(from))) return fail(400, "invalid_from", "from must be YYYY-MM-DD.");
  if (from < today || from > addDays(today, 28)) return fail(400, "invalid_from", "from must be between today and 4 weeks ahead.");
  const days = Math.max(1, Math.min(28, Number(p.get("days")) || 7));
  const venues = await listVenues(c.db, c.artistId, { q: p.get("q") ?? "", fromDay: from, days });
  return ok({
    from, days,
    data: venues.map(({ studio, halls }) => ({
      studio: { id: studio.id, slug: studio.slug, name: studio.name, area: studio.area, lat: studio.lat, lng: studio.lng },
      halls: halls.map((h) => ({
        id: h.id, name: h.name, capacity_people: h.capacity_people, size_sqft: h.size_sqft, floor: h.floor, facilities: h.facilities,
        photo_url: h.photo_url, notes: h.notes, hours: h.hours, days: h.days, requested: h.requested,
      })),
    })),
  });
}
