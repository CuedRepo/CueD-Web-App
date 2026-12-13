import { NextResponse } from "next/server";
import { fail, ok, preflight, requireStudioOrAdmin } from "@/lib/api";
import { listEnrollments } from "@/lib/regulars-server";

export const OPTIONS = preflight;
export const dynamic = "force-dynamic";

/**
 * GET /api/v1/studio/regulars/requests — join requests for this studio's regular classes: `waiting` (status
 * requested, oldest first) and `decided` (last 60 days). Each has the dancer's name and phone, plan, amount_inr,
 * ref_code (the note to look for in the payment) and utr. Admin: ?studio_id=
 */
export async function GET(req: Request) {
  const c = await requireStudioOrAdmin(req, new URL(req.url).searchParams.get("studio_id"));
  if (c instanceof NextResponse) return c;
  const list = await listEnrollments(c.db, c.studioId);
  if (!list) return fail(503, "not_ready", "Regulars need migration 0038 first.");
  return ok(list);
}
