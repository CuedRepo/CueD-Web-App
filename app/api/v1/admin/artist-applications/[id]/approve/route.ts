import { NextResponse, after } from "next/server";
import { fail, ok, preflight, readJson, requireAdmin } from "@/lib/api";
import { approveApplication } from "@/lib/artist-accounts";
import { notifyArtistOfDecision } from "@/lib/notify";

export const OPTIONS = preflight;

/**
 * POST /api/v1/admin/artist-applications/{id}/approve — { link_to? }: link that listed artist (or the applicant's own
 * claim); otherwise a new artist is created, unless someone on cueD has the same handle or phone (409, link instead).
 */
export async function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const c = await requireAdmin(req);
  if (c instanceof NextResponse) return c;
  const id = (await params).id;
  const b = await readJson<{ link_to: string }>(req);
  const r = await approveApplication(c.db, id, typeof b.link_to === "string" ? b.link_to : null);
  if ("error" in r) return fail(/Already on cueD/.test(r.error) ? 409 : 400, /Already on cueD/.test(r.error) ? "artist_match" : "approve_failed", r.error);
  after(() => notifyArtistOfDecision(id));
  return ok({ data: { artist_id: r.artistId } });
}
