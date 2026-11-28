import { NextResponse } from "next/server";
import { ok, fail, preflight, readJson, requireStudio } from "@/lib/api";

export const OPTIONS = preflight;

/** GET /api/v1/studio/me — the signed-in studio's details (including private booking email). */
export async function GET(req: Request) {
  const c = await requireStudio(req);
  if (c instanceof NextResponse) return c;
  const [{ data: studio }, { data: priv }] = await Promise.all([
    c.db.from("studios").select("id, slug, name, area, address, lat, lng, instagram, website, description").eq("id", c.studioId).single(),
    c.db.rpc("my_studio_private").maybeSingle(),
  ]);
  const p = (priv ?? {}) as { notify_email?: string | null; payout_account_id?: string | null };
  return ok({ data: { ...studio, notify_email: p.notify_email ?? null, payments_enabled: Boolean(p.payout_account_id) } });
}

/** PATCH /api/v1/studio/me  { area, address, lat, lng, notify_email, instagram } */
export async function PATCH(req: Request) {
  const c = await requireStudio(req);
  if (c instanceof NextResponse) return c;
  const b = await readJson<{ area: string; address: string; lat: number; lng: number; notify_email: string; instagram: string }>(req);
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
