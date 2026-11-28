import { NextResponse } from "next/server";
import { ok, fail, preflight, requireStudio } from "@/lib/api";

export const OPTIONS = preflight;

/** GET /api/v1/studio/bookings?workshop_id=… — confirmed registrations, newest first. */
export async function GET(req: Request) {
  const c = await requireStudio(req);
  if (c instanceof NextResponse) return c;
  const wid = new URL(req.url).searchParams.get("workshop_id");
  let q = c.db.from("bookings")
    .select("id, name, phone, email, age, amount_inr, status, created_at, paid_at, workshop:workshops!inner(id, title, choreographer_name, starts_at)")
    .eq("studio_id", c.studioId).in("status", ["paid", "test"]).order("created_at", { ascending: false }).limit(500);
  if (wid) q = q.eq("workshop_id", wid);
  const { data, error } = await q;
  return error ? fail(500, "read_failed", error.message) : ok({ data });
}
