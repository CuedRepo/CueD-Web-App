import { NextResponse } from "next/server";
import { fail, ok, preflight, requireStudioOrAdmin } from "@/lib/api";
import { getHall } from "@/lib/halls";

export const OPTIONS = preflight;

/** DELETE /api/v1/studio/halls/{id}/blocks/{blockId} — removes a blocked time. */
export async function DELETE(req: Request, { params }: { params: Promise<{ id: string; blockId: string }> }) {
  const { id, blockId } = await params;
  const c = await requireStudioOrAdmin(req, new URL(req.url).searchParams.get("studio_id"));
  if (c instanceof NextResponse) return c;
  if (!(await getHall(c.db, c.studioId, id))) return fail(404, "not_found", "Hall not found for this studio.");
  const { data, error } = await c.db.from("hall_blocks").delete().eq("id", blockId).eq("hall_id", id).select("id");
  if (error) return fail(500, "delete_failed", "Couldn't remove that block. Try again.");
  if (!data?.length) return fail(404, "not_found", "Block not found.");
  return ok({ deleted: true });
}
