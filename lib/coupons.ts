import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { CouponRule } from "./pricing";

export type CouponErrorCode =
  | "coupon_not_found" | "coupon_paused" | "coupon_expired" | "coupon_not_started" | "coupon_used_up"
  | "coupon_already_used" | "coupon_min_order" | "coupon_not_for_these_workshops";

export function couponMessage(code: CouponErrorCode, shortByInr?: number): string {
  switch (code) {
    case "coupon_paused": return "This code is paused right now.";
    case "coupon_expired": return "This code has expired.";
    case "coupon_not_started": return "This code isn't active yet.";
    case "coupon_used_up": return "This code has been fully used.";
    case "coupon_already_used": return "You've already used this code.";
    case "coupon_min_order": return `Add ₹${(shortByInr ?? 0).toLocaleString("en-IN")} more to use this code.`;
    case "coupon_not_for_these_workshops": return "This code doesn't work for this workshop.";
    default: return "That code doesn't exist. Check the spelling?";
  }
}

export const cleanCode = (v: unknown) => String(v ?? "").trim().toUpperCase().replace(/[^A-Z0-9]/g, "").slice(0, 20);

type Row = {
  id: string; studio_id: string; code: string; kind: "percent" | "flat"; value: number; max_discount_inr: number | null;
  min_order_inr: number | null; valid_from: string | null; valid_until: string | null; max_uses: number | null;
  max_uses_per_email: number | null; workshop_ids: string[] | null; active: boolean;
};

/**
 * Finds a coupon for the studios in the basket and checks dates and limits. `db` must be the service-role
 * client (dancers can't read coupons). Pricing rules (min order, which workshops) are checked by priceOrder().
 * Limits count only confirmed bookings, so two people racing for the last use can both get it (accepted).
 */
export async function findCoupon(
  db: SupabaseClient, rawCode: unknown, studioIds: string[], email?: string | null,
): Promise<{ ok: true; coupon: CouponRule } | { ok: false; code: CouponErrorCode }> {
  const code = cleanCode(rawCode);
  if (code.length < 3 || studioIds.length === 0) return { ok: false, code: "coupon_not_found" };
  const { data } = await db.from("coupons").select("*").eq("code", code).in("studio_id", studioIds).limit(1).maybeSingle();
  const c = data as Row | null;
  if (!c) return { ok: false, code: "coupon_not_found" };
  if (!c.active) return { ok: false, code: "coupon_paused" };
  const now = Date.now();
  if (c.valid_from && Date.parse(c.valid_from) > now) return { ok: false, code: "coupon_not_started" };
  if (c.valid_until && Date.parse(c.valid_until) < now) return { ok: false, code: "coupon_expired" };
  if (c.max_uses) {
    const { count } = await db.from("coupon_redemptions").select("id", { count: "exact", head: true }).eq("coupon_id", c.id);
    if ((count ?? 0) >= c.max_uses) return { ok: false, code: "coupon_used_up" };
  }
  const mail = email?.trim().toLowerCase();
  if (mail && c.max_uses_per_email) {
    const { count } = await db.from("coupon_redemptions").select("id", { count: "exact", head: true }).eq("coupon_id", c.id).eq("email", mail);
    if ((count ?? 0) >= c.max_uses_per_email) return { ok: false, code: "coupon_already_used" };
  }
  return {
    ok: true,
    coupon: {
      id: c.id, studioId: c.studio_id, kind: c.kind, value: c.value, maxDiscountInr: c.max_discount_inr,
      minOrderInr: c.min_order_inr, workshopIds: c.workshop_ids && c.workshop_ids.length ? c.workshop_ids : null,
    },
  };
}

/** Status for coupon lists: Ended, Paused, "Starts 20 Dec" (not started yet) or Live. */
export function couponStatus(c: { active: boolean; valid_from?: string | null; valid_until?: string | null }): { label: string; live: boolean } {
  const now = Date.now();
  if (c.valid_until && Date.parse(c.valid_until) < now) return { label: "Ended", live: false };
  if (!c.active) return { label: "Paused", live: false };
  if (c.valid_from && Date.parse(c.valid_from) > now) {
    const d = new Date(c.valid_from).toLocaleDateString("en-IN", { timeZone: "Asia/Kolkata", day: "numeric", month: "short" });
    return { label: `Starts ${d}`, live: false };
  }
  return { label: "Live", live: true };
}

/** "20% off (up to ₹150)", "₹100 off", for lists and the booking sheet. */
export function offerText(c: { kind: string; value: number; max_discount_inr?: number | null; min_order_inr?: number | null }) {
  const main = c.kind === "percent" ? `${c.value}% off` : `₹${c.value.toLocaleString("en-IN")} off`;
  const cap = c.kind === "percent" && c.max_discount_inr ? ` (up to ₹${c.max_discount_inr.toLocaleString("en-IN")})` : "";
  const min = c.min_order_inr ? ` on ₹${c.min_order_inr.toLocaleString("en-IN")}+` : "";
  return main + cap + min;
}
