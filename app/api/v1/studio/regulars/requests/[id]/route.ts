import { NextResponse } from "next/server";
import { fail, ok, preflight, readJson, requireStudioOrAdmin } from "@/lib/api";
import { decideEnrollment } from "@/lib/regulars-server";

export const OPTIONS = preflight;
type Ctx = { params: Promise<{ id: string }> };

/**
 * POST /api/v1/studio/regulars/requests/{id} — { status: "confirmed" } once the payment is in the studio's account, or
 * { status: "rejected", note: "Payment not received" } (a note is required; the dancer sees it). Only waiting requests.
 */
export async function POST(req: Request, { params }: Ctx) {
  const id = (await params).id;
  const b = await readJson<{ status: string; note: string; studio_id: string }>(req);
  const c = await requireStudioOrAdmin(req, b.studio_id);
  if (c instanceof NextResponse) return c;
  if (b.status !== "confirmed" && b.status !== "rejected") return fail(400, "invalid_status", 'status must be "confirmed" or "rejected".');
  const r = await decideEnrollment(c.db, id, b.status, typeof b.note === "string" ? b.note : null);
  if ("error" in r) return fail(r.status, r.code, r.error);
  return ok({ id, status: b.status });
}
