import { NextResponse } from "next/server";
import { fail, ok, preflight, readJson, requireStudioOrAdmin } from "@/lib/api";
import { getHall } from "@/lib/halls";
import { validateWeek } from "@/lib/venues";

export const OPTIONS = preflight;

/**
 * PUT /api/v1/studio/halls/{id}/hours — replaces the whole week in one call:
 * { hours: [{ weekday: 5, opens: "10:00", closes: "20:00" }, …] } (weekday 0 = Monday, Bengaluru time, 30-minute steps,
 * closes may be "24:00", ranges on a day must not overlap). An empty list closes every day.
 */
export async function PUT(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const id = (await params).id;
  const b = await readJson<{ hours: unknown; studio_id: string }>(req);
  const c = await requireStudioOrAdmin(req, b.studio_id);
  if (c instanceof NextResponse) return c;
  const week = validateWeek(b.hours ?? []);
  if ("error" in week) return fail(400, "invalid_hours", week.error);
  if (!(await getHall(c.db, c.studioId, id))) return fail(404, "not_found", "Hall not found for this studio.");
  const { error } = await c.db.rpc("set_hall_hours", { p_hall: id, p_hours: week.data });
  if (error) return fail(400, "save_failed", error.message.includes("overlap") ? "Two open ranges on the same day overlap." : "Couldn't save the hours. Try again.");
  return ok({ data: week.data });
}
