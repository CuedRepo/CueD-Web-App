import { NextResponse } from "next/server";
import { ok, fail, preflight, readJson, requireStudio } from "@/lib/api";
import { parseWorkshop } from "@/lib/workshop-input";

export const OPTIONS = preflight;
const FIELDS = "id, title, choreographer_name, song, style, level, starts_at, duration_minutes, price_inr, capacity, seats_filled, registration_url, video_url, status, created_at";

/** GET /api/v1/studio/workshops — this studio's workshops from the last week onwards, any status. */
export async function GET(req: Request) {
  const c = await requireStudio(req);
  if (c instanceof NextResponse) return c;
  const { data, error } = await c.db.from("workshops").select(FIELDS).eq("studio_id", c.studioId)
    .gte("starts_at", new Date(Date.now() - 7 * 86_400_000).toISOString()).order("starts_at");
  return error ? fail(500, "read_failed", error.message) : ok({ data });
}

/** POST /api/v1/studio/workshops — publish a workshop (goes live straight away). */
export async function POST(req: Request) {
  const c = await requireStudio(req);
  if (c instanceof NextResponse) return c;
  const parsed = parseWorkshop(await readJson<Record<string, unknown>>(req));
  if ("error" in parsed) return fail(400, "invalid_workshop", parsed.error);
  const { data, error } = await c.db.from("workshops")
    .insert({ ...parsed.data, studio_id: c.studioId, submitted_by: c.userId, status: "approved" })
    .select(FIELDS).single();
  return error ? fail(400, "create_failed", error.message) : ok({ data }, 201);
}
