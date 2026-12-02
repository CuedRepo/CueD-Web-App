import { NextResponse, after } from "next/server";
import { notifyArtistOfReply, notifyArtistOfWorkshop } from "@/lib/notify";
import { acceptRequest, getStudioRequest } from "@/lib/requests-server";
import { ok, fail, preflight, readJson, requireStudio } from "@/lib/api";
import { parseWorkshop } from "@/lib/workshop-input";
import { MEDIA_FIELDS } from "@/lib/data";
import { videoFields } from "@/lib/video";
import { getSplits, parseSharePercent, saveWorkshopShare } from "@/lib/earnings";
import { artistDisplay, resolveWorkshopArtist } from "@/lib/artists";
import { hallDbError, parseHallId } from "@/lib/hall-input";

export const OPTIONS = preflight;
const BASE = "id, title, choreographer_id, choreographer_name, song, starts_at, duration_minutes, price_inr, capacity, seats_filled, registration_url, video_url, status, created_at";
/** Media columns (0019) and hall_id (0024); without them the list falls back to BASE. */
const FIELDS = `${BASE}, ${MEDIA_FIELDS}, hall_id`;

/** GET /api/v1/studio/workshops — this studio's workshops from the last week onwards, any status. */
export async function GET(req: Request) {
  const c = await requireStudio(req);
  if (c instanceof NextResponse) return c;
  const since = new Date(Date.now() - 7 * 86_400_000).toISOString();
  const run = (f: string) => c.db.from("workshops").select(f).eq("studio_id", c.studioId).gte("starts_at", since).order("starts_at");
  let { data, error } = await run(FIELDS);
  if (error?.code === "42703") ({ data, error } = await run(BASE)); // before migration 0019
  if (error) return fail(500, "read_failed", error.message);
  const splits = await getSplits(c.db, c.studioId);
  return ok({ data: ((data ?? []) as unknown as { id: string; video_url: string | null }[]).map((w) => ({
    ...w, ...videoFields(w.video_url),
    artist_share_percent: splits.overrides.get(w.id) ?? splits.defaultShare,
    artist_share_is_default: !splits.overrides.has(w.id),
  })) });
}

/**
 * POST /api/v1/studio/workshops — publish a workshop (goes live straight away).
 * The artist: `choreographer_id` from GET /artists (preferred), or the older `choreographer_name` (+ `artist_instagram`),
 * which is linked to the same artist record (found or created, never duplicated). Either way the workshop's
 * choreographer_name and artist_instagram are copied from the artist record.
 */
export async function POST(req: Request) {
  const c = await requireStudio(req);
  if (c instanceof NextResponse) return c;
  const raw = await readJson<Record<string, unknown>>(req);
  const who = await resolveWorkshopArtist(raw, { studioId: c.studioId, callerDb: c.db, missingMessage: "choreographer_id (or choreographer_name) is required" });
  if (!who || "error" in who) return fail(400, "invalid_workshop", who?.error ?? "choreographer_id (or choreographer_name) is required");
  const body: Record<string, unknown> = { ...raw, ...artistDisplay(who.artist) };
  const parsed = parseWorkshop(body, false, { studioId: c.studioId, lenientVideo: true });
  if ("error" in parsed) return fail(400, "invalid_workshop", parsed.error);
  const share = parseSharePercent(body.artist_share_percent);
  if (share === false) return fail(400, "invalid_workshop", "artist_share_percent must be a whole number from 0 to 100");
  // Optional: which of the studio's halls (GET /studio/halls). The database checks it's this studio's.
  const hallId = parseHallId(raw.hall_id);
  if (hallId === false) return fail(400, "invalid_workshop", "hall_id must be one of this studio's hall ids, or null");
  // Optional: the artist request this workshop answers (GET /studio/requests). Accepted when the workshop is saved.
  const requestId = typeof raw.request_id === "string" && raw.request_id ? raw.request_id : null;
  if (requestId) {
    const req = await getStudioRequest(c.db, c.studioId, requestId);
    if (!req) return fail(404, "request_not_found", "That request isn't one of this studio's.");
    if (req.status !== "pending") return fail(409, "request_not_pending", "That request isn't waiting for an answer any more.");
  }
  const { data, error } = await c.db.from("workshops")
    .insert({ ...parsed.data, ...(hallId === undefined ? {} : { hall_id: hallId }), choreographer_id: who.artist.id, studio_id: c.studioId, submitted_by: c.userId, status: "approved",
      ...(requestId ? { artist_notified_at: new Date().toISOString() } : {}) })
    .select(FIELDS).single();
  if (error) return error.message.includes("workshop_hall") ? fail(400, "invalid_hall", hallDbError(error.message).message) : fail(400, "create_failed", error.message);
  const row = data as unknown as { id: string; video_url: string | null };
  let requestAccepted: boolean | undefined;
  if (requestId) {
    const acc = await acceptRequest(c.db, requestId, row.id);
    requestAccepted = !("error" in acc);
    if (requestAccepted) after(() => notifyArtistOfReply(requestId));
  } else {
    after(() => notifyArtistOfWorkshop(row.id)); // the artist's "you're on cueD" email, once
  }
  // Optional: this workshop's own artist share (otherwise the studio default applies).
  if (share != null) {
    const err = await saveWorkshopShare(c.db, c.studioId, row.id, share);
    if (err) return fail(500, "split_failed", `The workshop was created, but its split wasn't saved: ${err}`);
  }
  return ok({ data: { ...row, ...videoFields(row.video_url) }, ...(requestId ? { request_accepted: requestAccepted } : {}) }, 201);
}
