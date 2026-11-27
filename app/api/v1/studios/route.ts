import { getStudios, getUpcomingWorkshops } from "@/lib/data";
import { directions } from "@/lib/maps";
import { ok, preflight } from "@/lib/api";

export const OPTIONS = preflight;

/** GET /api/v1/studios — all studios with location and upcoming count. */
export async function GET() {
  const [studios, workshops] = await Promise.all([getStudios(), getUpcomingWorkshops()]);
  return ok({
    data: studios.map((s) => ({ ...s, directions_url: directions(s), upcoming_count: workshops.filter((w) => w.studio.slug === s.slug).length })),
  });
}
