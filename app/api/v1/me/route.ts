import { clientFor, fail, ok, preflight, readJson } from "@/lib/api";

export const OPTIONS = preflight;
const FIELDS = "role, studio_id, full_name, phone, age, avatar_url, favourite_styles";

async function me(req: Request) {
  const db = await clientFor(req);
  if (!db) return { error: fail(503, "not_configured", "The database isn't connected yet.") };
  const { data: { user } } = await db.auth.getUser();
  if (!user) return { error: fail(401, "unauthorized", "Sign in first.") };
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
