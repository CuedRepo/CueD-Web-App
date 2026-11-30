import { NextResponse } from "next/server";
import { ok, fail, preflight, readJson, requireStudio } from "@/lib/api";
import { parseWorkshop } from "@/lib/workshop-input";
import { MEDIA_FIELDS } from "@/lib/data";
import { videoFields } from "@/lib/video";

export const OPTIONS = preflight;
const BASE = "id, title, choreographer_name, song, starts_at, duration_minutes, price_inr, capacity, seats_filled, registration_url, video_url, status, created_at";
const FIELDS = `${BASE}, ${MEDIA_FIELDS}`;

/** GET /api/v1/studio/workshops — this studio's workshops from the last week onwards, any status. */
export async function GET(req: Request) {
  const c = await requireStudio(req);
  if (c instanceof NextResponse) return c;
  const since = new Date(Date.now() - 7 * 86_400_000).toISOString();
  const run = (f: string) => c.db.from("workshops").select(f).eq("studio_id", c.studioId).gte("starts_at", since).order("starts_at");
  let { data, error } = await run(FIELDS);
  if (error?.code === "42703") ({ data, error } = await run(BASE)); // before migration 0019
  if (error) return fail(500, "read_failed", error.message);
  return ok({ data: ((data ?? []) as unknown as { video_url: string | null }[]).map((w) => ({ ...w, ...videoFields(w.video_url) })) });
}

/** POST /api/v1/studio/workshops — publish a workshop (goes live straight away). */
export async function POST(req: Request) {
  const c = await requireStudio(req);
  if (c instanceof NextResponse) return c;
  const parsed = parseWorkshop(await readJson<Record<string, unknown>>(req), false, { studioId: c.studioId, lenientVideo: true });
  if ("error" in parsed) return fail(400, "invalid_workshop", parsed.error);
  const { data, error } = await c.db.from("workshops")
    .insert({ ...parsed.data, studio_id: c.studioId, submitted_by: c.userId, status: "approved" })
    .select(FIELDS).single();
  return error ? fail(400, "create_failed", error.message) : ok({ data: { ...(data as unknown as { video_url: string | null }), ...videoFields((data as unknown as { video_url: string | null }).video_url) } }, 201);
}
