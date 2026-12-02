import { NextResponse } from "next/server";
import { fail, ok, preflight, readJson, requireStudioOrAdmin } from "@/lib/api";
import { HALL_FIELDS, hallWindows, listHalls } from "@/lib/halls";
import { hallDbError, parseHall } from "@/lib/hall-input";
import { HALL_MAX, todayIst } from "@/lib/venues";

export const OPTIONS = preflight;
export const dynamic = "force-dynamic";
const NEEDS_MIGRATION = "Halls need migration 0024 first.";

/**
 * GET /api/v1/studio/halls — this studio's halls in order, each with `hours` ([{ weekday, opens, closes }], weekday
 * 0 = Monday, Bengaluru time) and `next_7_days` (the free windows artists see). Admin: ?studio_id=
 */
export async function GET(req: Request) {
  const c = await requireStudioOrAdmin(req, new URL(req.url).searchParams.get("studio_id"));
  if (c instanceof NextResponse) return c;
  const halls = await listHalls(c.db, c.studioId);
  if (!halls) return fail(503, "not_ready", NEEDS_MIGRATION);
  const windows = await hallWindows(c.db, halls.filter((h) => h.active), todayIst(), 7);
  return ok({ data: halls.map((h) => ({ ...h, next_7_days: windows.get(h.id) ?? [] })), max: HALL_MAX });
}

/** POST /api/v1/studio/halls — add a hall: { name, capacity_people?, size_sqft?, floor?, facilities?, photo_url?, notes?, active? }. */
export async function POST(req: Request) {
  const b = await readJson<Record<string, unknown>>(req);
  const c = await requireStudioOrAdmin(req, b.studio_id);
  if (c instanceof NextResponse) return c;
  const parsed = parseHall(b, { studioId: c.studioId, admin: c.admin });
  if ("error" in parsed) return fail(400, "invalid_hall", parsed.error);
  const { data: last } = await c.db.from("studio_halls").select("sort").eq("studio_id", c.studioId).order("sort", { ascending: false }).limit(1).maybeSingle();
  const { data, error } = await c.db.from("studio_halls")
    .insert({ ...parsed.data, studio_id: c.studioId, sort: ((last?.sort as number | undefined) ?? -1) + 1 }).select(HALL_FIELDS).single();
  if (error || !data) { const e = hallDbError(error?.message); return fail(e.status, e.code, e.message); }
  return ok({ data: { ...data, hours: [] } }, 201);
}
