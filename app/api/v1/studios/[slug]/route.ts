import { getStudio, getUpcomingWorkshops } from "@/lib/data";
import { directions } from "@/lib/maps";
import { fail, ok, preflight } from "@/lib/api";

export const OPTIONS = preflight;

/** GET /api/v1/studios/{slug} — one studio and its upcoming workshops. */
export async function GET(_req: Request, { params }: { params: Promise<{ slug: string }> }) {
  const slug = (await params).slug;
  const studio = await getStudio(slug);
  if (!studio) return fail(404, "not_found", "Studio not found.");
  const workshops = (await getUpcomingWorkshops()).filter((w) => w.studio.slug === slug);
  return ok({ data: { ...studio, directions_url: directions(studio), workshops } });
}
