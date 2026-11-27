import { clientFor, fail, ok, preflight } from "@/lib/api";
import { getOverview } from "@/lib/admin-stats";

export const OPTIONS = preflight;
export const dynamic = "force-dynamic";

/** GET /api/v1/admin/overview — whole-platform numbers. Site admin accounts only. */
export async function GET(req: Request) {
  const db = await clientFor(req);
  if (!db) return fail(503, "not_configured", "The database isn't connected yet.");
  const { data: { user } } = await db.auth.getUser();
  if (!user) return fail(401, "unauthorized", "Sign in first.");
  const { data: profile } = await db.from("profiles").select("role").eq("id", user.id).maybeSingle();
  if (profile?.role !== "admin") return fail(403, "forbidden", "Site admin only.");
  const o = await getOverview();
  return o ? ok({ data: o }) : fail(503, "not_configured", "SUPABASE_SERVICE_ROLE_KEY is missing.");
}
