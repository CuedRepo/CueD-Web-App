import { NextResponse } from "next/server";
import { fail, ok, preflight, readJson, requireStudioOrAdmin } from "@/lib/api";
import { HALL_FIELDS } from "@/lib/halls";
import { hallDbError, parseHall } from "@/lib/hall-input";

export const OPTIONS = preflight;
type Ctx = { params: Promise<{ id: string }> };

/** PATCH /api/v1/studio/halls/{id} — change any hall fields, e.g. { active: false } to hide it from artists. */
export async function PATCH(req: Request, { params }: Ctx) {
  const id = (await params).id;
  const b = await readJson<Record<string, unknown>>(req);
  const c = await requireStudioOrAdmin(req, b.studio_id);
  if (c instanceof NextResponse) return c;
  const parsed = parseHall(b, { partial: true, studioId: c.studioId, admin: c.admin });
  if ("error" in parsed) return fail(400, "invalid_hall", parsed.error);
  if (!Object.keys(parsed.data).length) return fail(400, "nothing_to_update", "Send at least one field.");
  const { data, error } = await c.db.from("studio_halls").update(parsed.data).eq("id", id).eq("studio_id", c.studioId).select(HALL_FIELDS).maybeSingle();
  if (error) { const e = hallDbError(error.message); return fail(e.status, e.code, e.message); }
  if (!data) return fail(404, "not_found", "Hall not found for this studio.");
  return ok({ data });
}

/** DELETE /api/v1/studio/halls/{id} — removes the hall with its hours and blocks. Its workshops stay, with no hall. */
export async function DELETE(req: Request, { params }: Ctx) {
  const id = (await params).id;
  const c = await requireStudioOrAdmin(req, new URL(req.url).searchParams.get("studio_id"));
  if (c instanceof NextResponse) return c;
  const { data, error } = await c.db.from("studio_halls").delete().eq("id", id).eq("studio_id", c.studioId).select("id");
  if (error) return fail(500, "delete_failed", "Couldn't remove the hall. Try again.");
  if (!data?.length) return fail(404, "not_found", "Hall not found for this studio.");
  return ok({ deleted: true });
}
