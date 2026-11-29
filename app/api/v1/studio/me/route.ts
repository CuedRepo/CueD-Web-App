import { NextResponse } from "next/server";
import { normalizePolicy, policyText } from "@/lib/policy";
import { ok, fail, preflight, readJson, requireStudio } from "@/lib/api";

export const OPTIONS = preflight;

/** GET /api/v1/studio/me — the signed-in studio's details (including private booking email). */
export async function GET(req: Request) {
  const c = await requireStudio(req);
  if (c instanceof NextResponse) return c;
  const [{ data: studio }, { data: priv }] = await Promise.all([
    c.db.from("studios").select("id, slug, name, area, address, lat, lng, instagram, website, description, refund_policy_preset, refund_policy").eq("id", c.studioId).single(),
    c.db.rpc("my_studio_private").maybeSingle(),
  ]);
  const p = (priv ?? {}) as { notify_email?: string | null; payout_account_id?: string | null };
  return ok({ data: { ...studio, refund_policy_text: policyText(studio), notify_email: p.notify_email ?? null, payments_enabled: Boolean(p.payout_account_id) } });
}

/**
 * PATCH /api/v1/studio/me  { area, address, lat, lng, notify_email, instagram }
 * Optional { refund_policy_preset, refund_policy } sets the refund policy (preset null = cueD default).
 */
export async function PATCH(req: Request) {
  const c = await requireStudio(req);
  if (c instanceof NextResponse) return c;
  const b = await readJson<{ area: string; address: string; lat: number; lng: number; notify_email: string; instagram: string; refund_policy_preset: string | null; refund_policy: string }>(req);
  if ("refund_policy_preset" in b) {
    const p = normalizePolicy(b.refund_policy_preset, b.refund_policy);
    const r = await c.db.rpc("update_my_studio_policy", { p_preset: p.refund_policy_preset, p_text: p.refund_policy });
    if (r.error) return fail(400, "update_failed", r.error.message);
  }
  // A body with only the policy fields leaves the other details alone (update_my_studio overwrites all of them).
  if (Object.keys(b).every((k) => k === "refund_policy_preset" || k === "refund_policy")) return ok({ saved: true });
  const num = (v: unknown) => (v == null || v === "" ? null : Number.isFinite(Number(v)) ? Number(v) : null);
  const { error } = await c.db.rpc("update_my_studio", {
    p_area: b.area?.trim() || null,
    p_address: b.address?.trim() || null,
    p_lat: num(b.lat),
    p_lng: num(b.lng),
    p_notify_email: b.notify_email?.trim() || null,
    p_instagram: b.instagram?.replace(/^@/, "").trim() || null,
  });
  return error ? fail(400, "update_failed", error.message) : ok({ saved: true });
}
