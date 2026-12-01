import { getStudio, getStudioPhotos, getTeachers, getUpcomingWorkshops } from "@/lib/data";
import { directions } from "@/lib/maps";
import { whatsappUrl } from "@/lib/studio-profile";
import { fail, ok, preflight } from "@/lib/api";

export const OPTIONS = preflight;

/** GET /api/v1/studios/{slug} — one studio with its profile, teachers, gallery photos and upcoming workshops. */
export async function GET(_req: Request, { params }: { params: Promise<{ slug: string }> }) {
  const slug = (await params).slug;
  const studio = await getStudio(slug);
  if (!studio) return fail(404, "not_found", "Studio not found.");
  const [workshops, teachers, photos] = await Promise.all([
    getUpcomingWorkshops().then((all) => all.filter((w) => w.studio.slug === slug)),
    getTeachers(studio.id),
    getStudioPhotos(studio.id),
  ]);
  return ok({
    data: {
      ...studio,
      directions_url: directions(studio),
      whatsapp_url: whatsappUrl(studio),
      teachers,
      photos: photos.map((p) => ({ id: p.id, url: p.url })),
      workshops,
    },
  });
}
