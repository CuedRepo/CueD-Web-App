import "server-only";
import { getAdminSupabase } from "./admin";
import { studioAuthPassword } from "./auth";

export type AdminStudio = {
  id: string; slug: string; name: string; area: string | null; address: string | null; lat: number | null; lng: number | null;
  instagram: string | null; website: string | null; notify_email: string | null; payout_account_id: string | null; login_email: string | null;
  refund_policy_preset: string | null; refund_policy: string | null;
  about: string | null; phone: string | null; whatsapp: string | null; hours: string | null; google_maps_url: string | null;
  google_rating: number | null; google_review_count: number | null; rating_updated_at: string | null; facilities: string[]; cover_image_url: string | null;
};

/** Every studio with its private fields (booking email, payout account, login). Callers must check the admin role first. */
export async function getStudiosForAdmin(): Promise<AdminStudio[]> {
  const db = getAdminSupabase();
  if (!db) return [];
  const { data } = await db.from("studios")
    .select("id, slug, name, area, address, lat, lng, instagram, website, notify_email, payout_account_id, login_email, refund_policy_preset, refund_policy, " +
      "about, phone, whatsapp, hours, google_maps_url, google_rating, google_review_count, rating_updated_at, facilities, cover_image_url")
    .order("name");
  return (data ?? []) as unknown as AdminStudio[];
}

export const slugify = (s: string) => s.toLowerCase().normalize("NFKD").replace(/[^\w\s-]/g, "").trim().replace(/[\s_]+/g, "-").replace(/-+/g, "-").slice(0, 60);

/** "12.93, 77.62" or a Google Maps link containing @lat,lng or ?q=lat,lng. */
export function parseLocation(raw: string): { lat: number; lng: number } | null {
  const m = raw.match(/(-?\d{1,2}\.\d+)\s*,\s*(-?\d{1,3}\.\d+)/);
  if (!m) return null;
  const lat = Number(m[1]), lng = Number(m[2]);
  return Math.abs(lat) <= 90 && Math.abs(lng) <= 180 ? { lat, lng } : null;
}

async function findUserByEmail(email: string) {
  const db = getAdminSupabase()!;
  for (let page = 1; page < 50; page++) {
    const { data, error } = await db.auth.admin.listUsers({ page, perPage: 200 });
    if (error) throw error;
    const hit = data.users.find((u) => u.email?.toLowerCase() === email);
    if (hit || data.users.length < 200) return hit ?? null;
  }
  return null;
}

/**
 * Creates the studio's login, or resets its password. Username on the sign-in page is the studio name and the
 * starting password is also the studio name (same as scripts/create-studio-logins.mjs).
 * Refuses an email that already belongs to a dancer, another studio or an admin, so nobody's account is taken over.
 */
export async function setStudioLogin(studioId: string, rawEmail: string): Promise<{ ok: true; name: string } | { ok: false; error: string }> {
  const db = getAdminSupabase();
  if (!db) return { ok: false, error: "config" };
  const email = rawEmail.trim().toLowerCase();
  if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) return { ok: false, error: "email" };
  const { data: studio } = await db.from("studios").select("id, name, login_email").eq("id", studioId).maybeSingle();
  if (!studio) return { ok: false, error: "missing" };
  let user = await findUserByEmail(email);
  if (user) {
    const { data: prof } = await db.from("profiles").select("role, studio_id").eq("id", user.id).maybeSingle();
    if (!(prof?.role === "studio" && prof.studio_id === studio.id)) return { ok: false, error: "taken" };
    const { error } = await db.auth.admin.updateUserById(user.id, { password: studioAuthPassword(studio.name), email_confirm: true });
    if (error) return { ok: false, error: "failed" };
  } else {
    const r = await db.auth.admin.createUser({ email, password: studioAuthPassword(studio.name), email_confirm: true, user_metadata: { full_name: studio.name } });
    if (r.error || !r.data.user) return { ok: false, error: "failed" };
    user = r.data.user;
  }
  // A studio has one login: the previous login account (if any, and different) loses its studio link.
  if (studio.login_email && studio.login_email !== email) {
    const old = await findUserByEmail(studio.login_email);
    if (old) await db.from("profiles").update({ role: "user", studio_id: null }).eq("id", old.id).eq("studio_id", studio.id);
  }
  const linked = await db.from("profiles").update({ role: "studio", studio_id: studio.id }).eq("id", user.id);
  if (linked.error) return { ok: false, error: "failed" };
  const { error } = await db.from("studios").update({ login_email: email }).eq("id", studio.id);
  return error ? { ok: false, error: "failed" } : { ok: true, name: studio.name };
}
