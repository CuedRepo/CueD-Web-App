import { getUpcomingWorkshops } from "@/lib/data";
import { istDay } from "@/lib/format";
import { ok, preflight } from "@/lib/api";

export const OPTIONS = preflight;

/**
 * GET /api/v1/workshops — upcoming workshops, soonest first.
 * Query: from, to (YYYY-MM-DD, Bengaluru), style, studio (slug), artist, level, q, trending=true
 */
export async function GET(req: Request) {
  const p = new URL(req.url).searchParams;
  const q = p.get("q")?.toLowerCase().split(/\s+/).filter(Boolean) ?? [];
  const styles = p.get("style")?.split(",").map((s) => s.toLowerCase());
  const list = (await getUpcomingWorkshops()).filter((w) => {
    const day = istDay(w.starts_at);
    if (p.get("from") && day < p.get("from")!) return false;
    if (p.get("to") && day > p.get("to")!) return false;
    if (styles && !styles.includes(w.style.toLowerCase())) return false;
    if (p.get("studio") && w.studio.slug !== p.get("studio")) return false;
    if (p.get("artist") && w.choreographer_name.toLowerCase() !== p.get("artist")!.toLowerCase()) return false;
    if (p.get("level") && w.level !== p.get("level")) return false;
    if (p.get("trending") === "true" && !w.trending) return false;
    const hay = `${w.title} ${w.choreographer_name} ${w.style} ${w.studio.name} ${w.song ?? ""}`.toLowerCase();
    return q.every((t) => hay.includes(t));
  });
  return ok({ data: list, count: list.length });
}
