import { NextResponse } from "next/server";
import { fail, ok, preflight, readJson, requireStudioOrAdmin } from "@/lib/api";
import { GALLERY_MAX, photoDbError, photoUrlProblem, photosThatFit, validOrder } from "@/lib/gallery";
import { listPhotos, refreshGalleryPages, saveOrder } from "@/lib/gallery-server";

export const OPTIONS = preflight;
export const dynamic = "force-dynamic";

const NEEDS_MIGRATION = "The photo gallery needs migration 0022 first.";

/** GET /api/v1/studio/photos — this studio's gallery in order: { data: [{ id, url, sort }], max }. Admin: ?studio_id= */
export async function GET(req: Request) {
  const c = await requireStudioOrAdmin(req, new URL(req.url).searchParams.get("studio_id"));
  if (c instanceof NextResponse) return c;
  const list = await listPhotos(c.db, c.studioId);
  if (!list) return fail(503, "not_ready", NEEDS_MIGRATION);
  return ok({ data: list, max: GALLERY_MAX });
}

/**
 * POST /api/v1/studio/photos  { url, studio_id? } — adds one photo at the end. `url` is the public_url from
 * POST /studio/uploads (kind "photo"); it must be in this studio's folder. 409 photo_limit at 12 photos.
 */
export async function POST(req: Request) {
  const b = await readJson<{ url: string; studio_id: string }>(req);
  const c = await requireStudioOrAdmin(req, b.studio_id);
  if (c instanceof NextResponse) return c;
  const problem = photoUrlProblem(b.url, c.studioId);
  if (problem) return fail(400, "invalid_url", problem);
  const list = await listPhotos(c.db, c.studioId);
  if (!list) return fail(503, "not_ready", NEEDS_MIGRATION);
  if (photosThatFit(list.length, 1) === 0) return fail(409, "photo_limit", photoDbError("studio_photo_limit").message);
  const sort = list.reduce((m, p) => Math.max(m, p.sort), -1) + 1;
  // The caller's own client: row-level security and the 0022 trigger (12 max, own folder) apply too.
  const { data, error } = await c.db.from("studio_photos").insert({ studio_id: c.studioId, url: String(b.url).trim(), sort }).select("id, url, sort").single();
  if (error || !data) { const e = photoDbError(error?.message); return fail(e.status, e.code, e.message); }
  refreshGalleryPages();
  return ok({ data }, 201);
}

/** PATCH /api/v1/studio/photos  { order: [id, …], studio_id? } — the whole gallery in its new order. */
export async function PATCH(req: Request) {
  const b = await readJson<{ order: string[]; studio_id: string }>(req);
  const c = await requireStudioOrAdmin(req, b.studio_id);
  if (c instanceof NextResponse) return c;
  const list = await listPhotos(c.db, c.studioId);
  if (!list) return fail(503, "not_ready", NEEDS_MIGRATION);
  if (!validOrder(list.map((p) => p.id), b.order)) return fail(400, "invalid_order", "Send order: every photo id of this studio, once each, in the new order.");
  const error = await saveOrder(c.db, c.studioId, b.order);
  if (error) return fail(500, "reorder_failed", "Couldn't save the new order. Try again.");
  refreshGalleryPages();
  return ok({ data: await listPhotos(c.db, c.studioId) });
}
