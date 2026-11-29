import { getStudios, getTeachers, getUpcomingWorkshops } from "@/lib/data";
import { directions } from "@/lib/maps";
import { whatsappUrl } from "@/lib/studio-profile";
import { ok, preflight } from "@/lib/api";

export const OPTIONS = preflight;

/** GET /api/v1/studios — all studios with location, profile, teachers and upcoming count. */
export async function GET() {
  const [studios, workshops, teachers] = await Promise.all([getStudios(), getUpcomingWorkshops(), getTeachers()]);
  return ok({
    data: studios.map((s) => ({
      ...s,
      directions_url: directions(s),
      whatsapp_url: whatsappUrl(s),
      teachers: teachers.filter((t) => t.studio_id === s.id),
      upcoming_count: workshops.filter((w) => w.studio.slug === s.slug).length,
    })),
  });
}
