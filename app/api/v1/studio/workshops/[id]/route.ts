import { NextResponse } from "next/server";
import { ok, fail, preflight, readJson, requireStudio } from "@/lib/api";
import { parseWorkshop } from "@/lib/workshop-input";

export const OPTIONS = preflight;

/** PATCH /api/v1/studio/workshops/{id} — update any fields, e.g. { seats_filled: 22, capacity: 25 }. */
export async function PATCH(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const c = await requireStudio(req);
  if (c instanceof NextResponse) return c;
  const parsed = parseWorkshop(await readJson<Record<string, unknown>>(req), true, { studioId: c.studioId, lenientVideo: true });
  if ("error" in parsed) return fail(400, "invalid_workshop", parsed.error);
  if (Object.keys(parsed.data).length === 0) return fail(400, "nothing_to_update", "Send at least one field.");
  const { data, error } = await c.db.from("workshops").update(parsed.data)
    .eq("id", (await params).id).eq("studio_id", c.studioId).select("id").maybeSingle();
  if (error) return fail(400, "update_failed", error.message);
  return data ? ok({ saved: true }) : fail(404, "not_found", "Workshop not found for this studio.");
}
