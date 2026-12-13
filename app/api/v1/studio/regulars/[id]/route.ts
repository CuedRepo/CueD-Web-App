import { NextResponse } from "next/server";
import { fail, ok, preflight, readJson, requireStudioOrAdmin } from "@/lib/api";
import { deleteRegularClass, listRegularClasses, saveRegularClass } from "@/lib/regulars-server";

export const OPTIONS = preflight;
type Ctx = { params: Promise<{ id: string }> };

/**
 * PATCH /api/v1/studio/regulars/{id} — change any class fields, e.g. { status: "full" }. Sending `slots` replaces the
 * whole week.
 */
export async function PATCH(req: Request, { params }: Ctx) {
  const id = (await params).id;
  const b = await readJson<Record<string, unknown>>(req);
  const c = await requireStudioOrAdmin(req, b.studio_id);
  if (c instanceof NextResponse) return c;
  const { studio_id: _ignored, ...fields } = b;
  void _ignored;
  if (!Object.keys(fields).length) return fail(400, "nothing_to_update", "Send at least one field.");
  const r = await saveRegularClass(c.db, c.studioId, fields, id);
  if ("error" in r) return fail(r.status, r.code, r.error);
  const data = (await listRegularClasses(c.db, c.studioId))?.find((x) => x.id === id);
  return data ? ok({ data }) : fail(404, "not_found", "Class not found for this studio.");
}

/** DELETE /api/v1/studio/regulars/{id} — deletes a class nobody has asked to join (409 has_requests otherwise: pause it). */
export async function DELETE(req: Request, { params }: Ctx) {
  const id = (await params).id;
  const c = await requireStudioOrAdmin(req, new URL(req.url).searchParams.get("studio_id"));
  if (c instanceof NextResponse) return c;
  const r = await deleteRegularClass(c.db, c.studioId, id);
  if ("error" in r) return fail(r.status, r.code, r.error);
  return ok({ deleted: true });
}
