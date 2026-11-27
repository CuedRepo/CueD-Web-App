import { clientFor, fail, ok, preflight } from "@/lib/api";

export const OPTIONS = preflight;

/** GET /api/v1/me/bookings — the signed-in dancer's confirmed bookings, newest first. */
export async function GET(req: Request) {
  const db = await clientFor(req);
  if (!db) return fail(503, "not_configured", "The database isn't connected yet.");
  const { data: { user } } = await db.auth.getUser();
  if (!user) return fail(401, "unauthorized", "Sign in first.");
  const { data, error } = await db
    .from("bookings")
    .select("id, amount_inr, fee_inr, status, created_at, workshop:workshops!inner(id, title, choreographer_name, style, starts_at, duration_minutes, studio:studios(slug, name))")
    .eq("user_id", user.id)
    .in("status", ["paid", "test"])
    .order("created_at", { ascending: false });
  return error ? fail(500, "read_failed", error.message) : ok({ data });
}
