import { NextResponse, after } from "next/server";
import { fail, ok, preflight, readJson, requireAdmin } from "@/lib/api";
import { rejectApplication } from "@/lib/artist-accounts";
import { notifyArtistOfDecision } from "@/lib/notify";

export const OPTIONS = preflight;

/** POST /api/v1/admin/artist-applications/{id}/reject — { note } (required, shown to the artist, up to 500 characters). */
export async function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const c = await requireAdmin(req);
  if (c instanceof NextResponse) return c;
  const id = (await params).id;
  const b = await readJson<{ note: string }>(req);
  const r = await rejectApplication(c.db, id, typeof b.note === "string" ? b.note : "");
  if ("error" in r) return fail(400, "reject_failed", r.error);
  after(() => notifyArtistOfDecision(id));
  return ok({ data: { status: "rejected" } });
}
