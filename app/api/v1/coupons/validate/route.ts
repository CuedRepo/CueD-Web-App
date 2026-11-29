import { fail, ok, preflight, readJson } from "@/lib/api";
import { getAdminSupabase } from "@/lib/admin";
import { cleanCode, couponMessage, findCoupon } from "@/lib/coupons";
import { priceOrder } from "@/lib/pricing";
import { CONVENIENCE_FEE_PERCENT } from "@/lib/fees";

export const OPTIONS = preflight;

/**
 * POST /api/v1/coupons/validate  { code, items: [workshop_id], email? }
 * Returns the priced breakdown with the coupon applied, or 400 with a coupon_* error code and a message to show.
 * The email (if given) checks the one-use-per-person limit; it's checked again when the booking starts.
 */
export async function POST(req: Request) {
  const b = await readJson<{ code: string; items: string[]; email: string }>(req);
  const code = cleanCode(b.code);
  const ids = [...new Set(Array.isArray(b.items) ? b.items.map(String) : [])].slice(0, 6);
  if (!code) return fail(400, "coupon_not_found", couponMessage("coupon_not_found"));
  if (ids.length === 0) return fail(400, "invalid_items", "Add a workshop first.");
  const db = getAdminSupabase();
  if (!db) return fail(400, "coupon_not_found", couponMessage("coupon_not_found")); // sample mode: no coupons
  const { data } = await db.from("workshops").select("id, studio_id, price_inr, status").in("id", ids);
  const rows = (data ?? []).filter((w) => w.status === "approved") as { id: string; studio_id: string; price_inr: number | null }[];
  if (rows.length === 0) return fail(404, "not_bookable", "This workshop isn't open for booking.");
  const found = await findCoupon(db, code, [...new Set(rows.map((r) => r.studio_id))], b.email);
  if (!found.ok) return fail(400, found.code, couponMessage(found.code));
  const priced = priceOrder({
    items: rows.map((r) => ({ workshopId: r.id, studioId: r.studio_id, priceInr: r.price_inr ?? 0 })),
    coupon: found.coupon, feePercent: CONVENIENCE_FEE_PERCENT,
  });
  if (priced.couponError) return fail(400, priced.couponError.code, couponMessage(priced.couponError.code, priced.couponError.shortByInr));
  return ok({
    code,
    lines: priced.lines.map((l) => ({ workshop_id: l.workshopId, list_price_inr: l.listPriceInr, coupon_discount_inr: l.couponDiscountInr, amount_inr: l.amountInr, fee_inr: l.feeInr })),
    subtotal_inr: priced.subtotalInr,
    coupon_discount_inr: priced.couponDiscountInr,
    fee_inr: priced.feeInr,
    total_inr: priced.totalInr,
  });
}
