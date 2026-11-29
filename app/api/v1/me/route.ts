import { clientFor, fail, ok, preflight, readJson } from "@/lib/api";
import { getAdminSupabase } from "@/lib/admin";
import { ensureProfile, USER_ROLES } from "@/lib/supabase";

export const OPTIONS = preflight;
const FIELDS = "role, studio_id, full_name, phone, age, avatar_url, favourite_styles";

async function me(req: Request) {
  const db = await clientFor(req);
  if (!db) return { error: fail(503, "not_configured", "The database isn't connected yet.") };
  const { data: { user } } = await db.auth.getUser();
  if (!user) return { error: fail(401, "unauthorized", "Sign in first.") };
  await ensureProfile(user); // a missing profile row would make PATCH save nothing
  return { db, user };
}

/** GET /api/v1/me — the signed-in dancer's (or studio's) profile. */
export async function GET(req: Request) {
  const r = await me(req);
  if ("error" in r) return r.error;
  const { data } = await r.db.from("profiles").select(FIELDS).eq("id", r.user.id).maybeSingle();
  return ok({ data: { id: r.user.id, email: r.user.email, ...data } });
}

/** PATCH /api/v1/me  { full_name, phone, age, favourite_styles } */
export async function PATCH(req: Request) {
  const r = await me(req);
  if ("error" in r) return r.error;
  const b = await readJson<{ full_name: string; phone: string; age: number; favourite_styles: string[] }>(req);
  const age = Number(b.age);
  const { error } = await r.db.rpc("update_my_profile", {
    p_full_name: b.full_name?.trim() || null,
    p_phone: b.phone?.replace(/[^\d+]/g, "") || null,
    p_age: Number.isInteger(age) && age >= 5 && age <= 100 ? age : null,
    p_favourite_styles: Array.isArray(b.favourite_styles) ? b.favourite_styles.map(String).slice(0, 20) : [],
  });
  return error ? fail(400, "update_failed", error.message) : ok({ saved: true });
}

/** DELETE /api/v1/me  { confirm: "DELETE" } — deletes a dancer's account. Their bookings stay with the studios. */
export async function DELETE(req: Request) {
  const r = await me(req);
  if ("error" in r) return r.error;
  const { confirm } = await readJson<{ confirm: string }>(req);
  if (confirm !== "DELETE") return fail(400, "confirm_required", 'Send { "confirm": "DELETE" }.');
  const { data: profile } = await r.db.from("profiles").select("role").eq("id", r.user.id).maybeSingle();
  if (!USER_ROLES.includes(profile?.role)) return fail(403, "forbidden", "Studio and admin accounts are removed by the cueD team.");
  const admin = getAdminSupabase();
  if (!admin) return fail(503, "not_configured", "The database isn't connected yet.");
  await admin.from("bookings").update({ user_id: null }).eq("user_id", r.user.id);
  const { error } = await admin.auth.admin.deleteUser(r.user.id);
  return error ? fail(500, "delete_failed", "Couldn't delete the account.") : ok({ deleted: true });
}
