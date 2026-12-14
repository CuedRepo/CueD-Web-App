import { clientFor, fail, ok, preflight } from "@/lib/api";
import { getAdminSupabase } from "@/lib/admin";
import { studioPosters } from "@/lib/poster-library";

export const OPTIONS = preflight;
export const dynamic = "force-dynamic";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/**
 * GET /api/v1/studio/posters — the studio's saved posters, newest first: { posters: [{ url, label }] }. These are the
 * copies the imports saved and every poster its workshops have used. Any of them can be set as a workshop's
 * poster_url. Studios get their own; the site admin passes ?studio_id=.
 */
export async function GET(req: Request) {
  const db = await clientFor(req);
  const admin = getAdminSupabase();
  if (!db || !admin) return fail(503, "not_configured", "Saved posters need the database connected.");
  const { data: { user } } = await db.auth.getUser();
  if (!user) return fail(401, "unauthorized", "Sign in as a studio first.");
  const { data: profile } = await db.from("profiles").select("role, studio_id").eq("id", user.id).maybeSingle();
  let studioId: string | null = null;
  if (profile?.role === "studio" && profile.studio_id) studioId = profile.studio_id as string;
  else if (profile?.role === "admin") {
    const asked = new URL(req.url).searchParams.get("studio_id") ?? "";
    studioId = UUID.test(asked) ? asked : null;
    if (!studioId) return fail(400, "studio_required", "Pick the studio first.");
  } else return fail(403, "not_a_studio", "Only studios have saved posters.");
  return ok({ posters: await studioPosters(admin, studioId) });
}
