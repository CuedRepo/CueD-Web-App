import { NextResponse, after } from "next/server";
import { notifyArtistOfWorkshop } from "@/lib/notify";
import { ok, fail, preflight, readJson, requireStudio } from "@/lib/api";
import { parseWorkshop } from "@/lib/workshop-input";
import { parseSharePercent, saveWorkshopShare } from "@/lib/earnings";
import { artistDisplay, resolveWorkshopArtist } from "@/lib/artists";
import { hallDbError, parseHallId } from "@/lib/hall-input";

export const OPTIONS = preflight;

/**
 * PATCH /api/v1/studio/workshops/{id} — update any fields, e.g. { seats_filled: 22, capacity: 25 }.
 * `artist_share_percent` (0–100) sets this workshop's own artist share; null goes back to the studio default.
 * `choreographer_id` switches the artist; the older `choreographer_name` / `artist_instagram` still work and are linked
 * to one artist record (resending the current name keeps the current artist).
 */
export async function PATCH(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const c = await requireStudio(req);
  if (c instanceof NextResponse) return c;
  const id = (await params).id;
  const raw = await readJson<Record<string, unknown>>(req);
  const { data: current } = await c.db.from("workshops").select("id, choreographer_id, choreographer_name, artist_instagram").eq("id", id).eq("studio_id", c.studioId).maybeSingle();
  if (!current) return fail(404, "not_found", "Workshop not found for this studio.");
  const who = await resolveWorkshopArtist(raw, { studioId: c.studioId, callerDb: c.db, partial: true, current: current as { choreographer_id: string | null; choreographer_name: string; artist_instagram: string | null } });
  if (who && "error" in who) return fail(400, "invalid_workshop", who.error);
  const body: Record<string, unknown> = who ? { ...raw, ...artistDisplay(who.artist) } : raw;
  const parsed = parseWorkshop(body, true, { studioId: c.studioId, lenientVideo: true });
  if ("error" in parsed) return fail(400, "invalid_workshop", parsed.error);
  const hasShare = "artist_share_percent" in body;
  const share = parseSharePercent(body.artist_share_percent);
  if (hasShare && share === false) return fail(400, "invalid_workshop", "artist_share_percent must be a whole number from 0 to 100, or null");
  const hallId = parseHallId(raw.hall_id);
  if (hallId === false) return fail(400, "invalid_workshop", "hall_id must be one of this studio's hall ids, or null");
  // Switching to a different artist resets the "you're on cueD" email so the new artist gets one.
  const artistChanged = !!who && who.artist.id !== (current as { choreographer_id: string | null }).choreographer_id;
  const changes: Record<string, unknown> = {
    ...parsed.data, ...(who ? { choreographer_id: who.artist.id } : {}), ...(hallId === undefined ? {} : { hall_id: hallId }),
    ...(artistChanged ? { artist_notified_at: null } : {}),
  };
  if (Object.keys(changes).length === 0 && !hasShare) return fail(400, "nothing_to_update", "Send at least one field.");
  // Check the workshop is this studio's (and apply any field changes).
  const q = Object.keys(changes).length
    ? c.db.from("workshops").update(changes).eq("id", id).eq("studio_id", c.studioId).select("id").maybeSingle()
    : c.db.from("workshops").select("id").eq("id", id).eq("studio_id", c.studioId).maybeSingle();
  const { data, error } = await q;
  if (error) return error.message.includes("workshop_hall") ? fail(400, "invalid_hall", hallDbError(error.message).message) : fail(400, "update_failed", error.message);
  if (!data) return fail(404, "not_found", "Workshop not found for this studio.");
  if (artistChanged) after(() => notifyArtistOfWorkshop(id));
  if (hasShare) {
    const err = await saveWorkshopShare(c.db, c.studioId, id, share === false ? null : share);
    if (err) return fail(500, "split_failed", err);
  }
  return ok({ saved: true });
}
