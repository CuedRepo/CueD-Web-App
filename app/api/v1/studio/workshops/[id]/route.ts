import { NextResponse } from "next/server";
import { ok, fail, preflight, readJson, requireStudio } from "@/lib/api";
import { parseWorkshop } from "@/lib/workshop-input";
import { parseSharePercent, saveWorkshopShare } from "@/lib/earnings";

export const OPTIONS = preflight;

/**
 * PATCH /api/v1/studio/workshops/{id} — update any fields, e.g. { seats_filled: 22, capacity: 25 }.
 * `artist_share_percent` (0–100) sets this workshop's own artist share; null goes back to the studio default.
 */
export async function PATCH(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const c = await requireStudio(req);
  if (c instanceof NextResponse) return c;
  const id = (await params).id;
  const body = await readJson<Record<string, unknown>>(req);
  const parsed = parseWorkshop(body, true, { studioId: c.studioId, lenientVideo: true });
  if ("error" in parsed) return fail(400, "invalid_workshop", parsed.error);
  const hasShare = "artist_share_percent" in body;
  const share = parseSharePercent(body.artist_share_percent);
  if (hasShare && share === false) return fail(400, "invalid_workshop", "artist_share_percent must be a whole number from 0 to 100, or null");
  if (Object.keys(parsed.data).length === 0 && !hasShare) return fail(400, "nothing_to_update", "Send at least one field.");
  // Check the workshop is this studio's (and apply any field changes).
  const q = Object.keys(parsed.data).length
    ? c.db.from("workshops").update(parsed.data).eq("id", id).eq("studio_id", c.studioId).select("id").maybeSingle()
    : c.db.from("workshops").select("id").eq("id", id).eq("studio_id", c.studioId).maybeSingle();
  const { data, error } = await q;
  if (error) return fail(400, "update_failed", error.message);
  if (!data) return fail(404, "not_found", "Workshop not found for this studio.");
  if (hasShare) {
    const err = await saveWorkshopShare(c.db, c.studioId, id, share === false ? null : share);
    if (err) return fail(500, "split_failed", err);
  }
  return ok({ saved: true });
}
