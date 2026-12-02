import { NextResponse } from "next/server";
import { fail, ok, preflight, readJson, requireStudioOrAdmin } from "@/lib/api";
import { getHall, listBlocks } from "@/lib/halls";
import { parseBlock } from "@/lib/venues";

export const OPTIONS = preflight;
export const dynamic = "force-dynamic";
type Ctx = { params: Promise<{ id: string }> };

/** GET /api/v1/studio/halls/{id}/blocks — upcoming blocked times: { data: [{ id, hall_id, starts_at, ends_at, reason }] }. */
export async function GET(req: Request, { params }: Ctx) {
  const id = (await params).id;
  const c = await requireStudioOrAdmin(req, new URL(req.url).searchParams.get("studio_id"));
  if (c instanceof NextResponse) return c;
  if (!(await getHall(c.db, c.studioId, id))) return fail(404, "not_found", "Hall not found for this studio.");
  return ok({ data: await listBlocks(c.db, [id]) });
}

/**
 * POST /api/v1/studio/halls/{id}/blocks — block time: { date: "YYYY-MM-DD" } for the whole day (Bengaluru midnight to
 * midnight), { date, from: "14:00", to: "16:00" } for some hours, or { starts_at, ends_at } (ISO). Optional private `reason`.
 */
export async function POST(req: Request, { params }: Ctx) {
  const id = (await params).id;
  const b = await readJson<Record<string, unknown>>(req);
  const c = await requireStudioOrAdmin(req, b.studio_id);
  if (c instanceof NextResponse) return c;
  const parsed = parseBlock(b);
  if ("error" in parsed) return fail(400, "invalid_block", parsed.error);
  if (!(await getHall(c.db, c.studioId, id))) return fail(404, "not_found", "Hall not found for this studio.");
  const { data, error } = await c.db.from("hall_blocks").insert({ ...parsed.data, hall_id: id }).select("id, hall_id, starts_at, ends_at, reason").single();
  if (error || !data) return fail(500, "save_failed", "Couldn't block that time. Try again.");
  return ok({ data }, 201);
}
