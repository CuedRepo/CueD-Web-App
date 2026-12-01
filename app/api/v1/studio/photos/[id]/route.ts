import { NextResponse } from "next/server";
import { fail, ok, preflight, readJson, requireStudioOrAdmin } from "@/lib/api";
import { moved } from "@/lib/gallery";
import { listPhotos, refreshGalleryPages, removeFile, saveOrder } from "@/lib/gallery-server";

export const OPTIONS = preflight;
export const dynamic = "force-dynamic";

type Ctx = { params: Promise<{ id: string }> };

/** PATCH /api/v1/studio/photos/{id}  { move: "up" | "down", studio_id? } — one place earlier or later. */
export async function PATCH(req: Request, { params }: Ctx) {
  const id = (await params).id;
  const b = await readJson<{ move: string; studio_id: string }>(req);
  const c = await requireStudioOrAdmin(req, b.studio_id);
  if (c instanceof NextResponse) return c;
  if (b.move !== "up" && b.move !== "down") return fail(400, "invalid_move", 'move must be "up" or "down".');
  const list = await listPhotos(c.db, c.studioId);
  if (!list?.some((p) => p.id === id)) return fail(404, "not_found", "Photo not found.");
  const ids = list.map((p) => p.id);
  const order = moved(ids, id, b.move === "up" ? -1 : 1);
  if (order !== ids) {
    const error = await saveOrder(c.db, c.studioId, order);
    if (error) return fail(500, "reorder_failed", "Couldn't save the new order. Try again.");
    refreshGalleryPages();
  }
  return ok({ data: await listPhotos(c.db, c.studioId) });
}

/** DELETE /api/v1/studio/photos/{id}?studio_id= — removes the photo (and, best effort, its file). */
export async function DELETE(req: Request, { params }: Ctx) {
  const id = (await params).id;
  const c = await requireStudioOrAdmin(req, new URL(req.url).searchParams.get("studio_id"));
  if (c instanceof NextResponse) return c;
  const { data, error } = await c.db.from("studio_photos").delete().eq("id", id).eq("studio_id", c.studioId).select("url");
  if (error) return fail(500, "delete_failed", "Couldn't remove the photo. Try again.");
  if (!data?.length) return fail(404, "not_found", "Photo not found.");
  await removeFile(data[0].url as string);
  refreshGalleryPages();
  return ok({ deleted: true });
}
