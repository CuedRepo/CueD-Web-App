import { NextResponse } from "next/server";
import { normalizePolicy, policyText } from "@/lib/policy";
import { normalizeProfile, PROFILE_KEYS, profileRpcArgs, whatsappUrl } from "@/lib/studio-profile";
import { STUDIO_FIELDS } from "@/lib/data";
import { ok, fail, preflight, readJson, requireStudio } from "@/lib/api";
import { getSplits, parseSharePercent, saveDefaultShare } from "@/lib/earnings";

export const OPTIONS = preflight;

/** GET /api/v1/studio/me — the signed-in studio's details (including private booking email), profile and teachers. */
export async function GET(req: Request) {
  const c = await requireStudio(req);
  if (c instanceof NextResponse) return c;
  const [{ data: studio }, { data: priv }, { data: teachers }, splits] = await Promise.all([
    c.db.from("studios").select(STUDIO_FIELDS).eq("id", c.studioId).single(),
    c.db.rpc("my_studio_private").maybeSingle(),
    c.db.from("studio_teachers").select("id, studio_id, name, instagram, photo_url, sort").eq("studio_id", c.studioId).order("sort"),
    getSplits(c.db, c.studioId),
  ]);
  const s = (studio ?? {}) as unknown as { name: string; whatsapp?: string | null; refund_policy_preset?: string | null; refund_policy?: string | null };
  const p = (priv ?? {}) as { notify_email?: string | null; payout_account_id?: string | null };
  return ok({
    data: {
      ...s,
      refund_policy_text: policyText(s),
      whatsapp_url: s.name ? whatsappUrl(s) : null,
      teachers: teachers ?? [],
      notify_email: p.notify_email ?? null,
      payments_enabled: Boolean(p.payout_account_id),
      artist_share_percent: splits.defaultShare,
    },
  });
}

const POLICY_KEYS = ["refund_policy_preset", "refund_policy"];
const DETAIL_KEYS = ["area", "address", "lat", "lng", "notify_email", "instagram"];

/**
 * PATCH /api/v1/studio/me
 * Any of: { area, address, lat, lng, notify_email, instagram } (sent together: missing ones are cleared),
 * { refund_policy_preset, refund_policy }, and profile fields
 * { about, phone, whatsapp, hours, google_maps_url, google_rating, google_review_count, facilities[], cover_image_url }.
 * Profile fields that aren't sent keep their current values.
 */
export async function PATCH(req: Request) {
  const c = await requireStudio(req);
  if (c instanceof NextResponse) return c;
  const b = await readJson<Record<string, unknown>>(req);
  const has = (keys: readonly string[]) => keys.some((k) => k in b);

  // Default artist/studio split (private). The studio gets 100 minus this.
  if ("artist_share_percent" in b) {
    const share = parseSharePercent(b.artist_share_percent);
    if (share === null || share === false) return fail(400, "invalid_split", "artist_share_percent must be a whole number from 0 to 100.");
    const err = await saveDefaultShare(c.db, c.studioId, share);
    if (err) return fail(500, "update_failed", err);
  }

  if (has(POLICY_KEYS)) {
    const p = normalizePolicy(b.refund_policy_preset, b.refund_policy);
    const r = await c.db.rpc("update_my_studio_policy", { p_preset: p.refund_policy_preset, p_text: p.refund_policy });
    if (r.error) return fail(400, "update_failed", r.error.message);
  }

  if (has(PROFILE_KEYS)) {
    const { data: cur } = await c.db.from("studios").select(PROFILE_KEYS.join(", ")).eq("id", c.studioId).single();
    const merged: Record<string, unknown> = { ...((cur ?? {}) as unknown as Record<string, unknown>) };
    for (const k of PROFILE_KEYS) if (k in b) merged[k] = b[k];
    const r = await c.db.rpc("update_my_studio_profile", profileRpcArgs(normalizeProfile((k) => merged[k])));
    if (r.error) return fail(400, "update_failed", r.error.message);
  }

  // The older details fields are saved together, as before. A body without them leaves them alone.
  if (!has(DETAIL_KEYS)) return ok({ saved: true });
  const str = (v: unknown) => (typeof v === "string" ? v.trim() : "");
  const num = (v: unknown) => (v == null || v === "" ? null : Number.isFinite(Number(v)) ? Number(v) : null);
  const { error } = await c.db.rpc("update_my_studio", {
    p_area: str(b.area) || null,
    p_address: str(b.address) || null,
    p_lat: num(b.lat),
    p_lng: num(b.lng),
    p_notify_email: str(b.notify_email) || null,
    p_instagram: str(b.instagram).replace(/^@/, "") || null,
  });
  return error ? fail(400, "update_failed", error.message) : ok({ saved: true });
}
