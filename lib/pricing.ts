// Pricing for one or more workshops: bundle discounts, one coupon, the convenience fee, and each studio's
// payout. Pure (no database, no env), so it's unit-tested in lib/pricing.test.ts and shared by the server,
// the booking sheet and, later, the bag checkout.
//
// Rules:
// 1. Start from each workshop's price.
// 2. Each studio's bundle discount applies to that studio's items (best tier the item count reaches).
// 3. At most one coupon. It applies only to its studio's items (and only to its workshop list, if set),
//    after the bundle discount, capped by max_discount_inr, never taking an item below ₹0.
// 4. The convenience fee is worked out on the discounted total.
// 5. Discounts come out of the studio's share; commission applies to the discounted price.
// 6. Whole rupees. Order-level discounts and the fee are spread across items so each booking stores its
//    own amounts, and the items add up exactly to the order total.

export type PriceItem = { workshopId: string; studioId: string; priceInr: number };
export type BundleTier = { minItems: number; percentOff: number };
export type CouponRule = {
  id: string; studioId: string; kind: "percent" | "flat"; value: number;
  maxDiscountInr: number | null; minOrderInr: number | null; workshopIds: string[] | null;
};

export type PricedLine = {
  workshopId: string; studioId: string;
  listPriceInr: number; bundleDiscountInr: number; couponDiscountInr: number;
  /** Final workshop price: the studio's side. */
  amountInr: number;
  /** This item's share of the convenience fee. */
  feeInr: number;
};

export type Priced = {
  lines: PricedLine[];
  subtotalInr: number; bundleDiscountInr: number; couponDiscountInr: number; feeInr: number; totalInr: number;
  /** Set when a coupon was given but can't apply. */
  couponError?: { code: "coupon_not_for_these_workshops" | "coupon_min_order"; shortByInr?: number };
  /** "Add 1 more from {studio} to save 10%" hints, per studio. */
  bundleHints: { studioId: string; addItems: number; percentOff: number }[];
};

const sum = (xs: number[]) => xs.reduce((a, b) => a + b, 0);

/**
 * Splits `total` whole rupees across `weights` in proportion (largest remainder), never giving an item more
 * than its weight. The parts always add up to exactly `total` (when total <= sum of weights).
 */
export function spread(total: number, weights: number[]): number[] {
  const W = sum(weights);
  if (total <= 0 || W <= 0) return weights.map(() => 0);
  const t = Math.min(total, W);
  const raw = weights.map((w) => (t * w) / W);
  const parts = raw.map(Math.floor);
  let left = t - sum(parts);
  const order = raw.map((r, i) => ({ i, frac: r - Math.floor(r) })).sort((a, b) => b.frac - a.frac || a.i - b.i);
  for (const { i } of order) {
    if (left <= 0) break;
    if (parts[i] < weights[i]) { parts[i] += 1; left -= 1; }
  }
  return parts;
}

/** The best tier the count reaches, or 0. */
export function bundlePercent(tiers: BundleTier[] | undefined, count: number): number {
  return (tiers ?? []).filter((t) => count >= t.minItems).reduce((best, t) => Math.max(best, t.percentOff), 0);
}

/** Convenience fee on an amount: percent of it, rounded up to the next rupee; nothing on ₹0. */
export const feeOn = (amountInr: number, feePercent: number) => (amountInr > 0 ? Math.ceil((amountInr * feePercent) / 100) : 0);

export function priceOrder(input: {
  items: PriceItem[];
  bundleTiers?: Record<string, BundleTier[]>;
  coupon?: CouponRule | null;
  feePercent: number;
}): Priced {
  const items = input.items.map((it) => ({ ...it, priceInr: Math.max(0, Math.round(it.priceInr || 0)) }));
  const lines: PricedLine[] = items.map((it) => ({
    workshopId: it.workshopId, studioId: it.studioId, listPriceInr: it.priceInr,
    bundleDiscountInr: 0, couponDiscountInr: 0, amountInr: it.priceInr, feeInr: 0,
  }));

  // 2. Bundle discount per studio.
  const studios = [...new Set(items.map((i) => i.studioId))];
  const bundleHints: Priced["bundleHints"] = [];
  for (const sid of studios) {
    const idx = lines.map((l, i) => (l.studioId === sid ? i : -1)).filter((i) => i >= 0);
    const tiers = input.bundleTiers?.[sid];
    const pct = bundlePercent(tiers, idx.length);
    if (pct > 0) {
      const base = idx.map((i) => lines[i].amountInr);
      const parts = spread(Math.round((sum(base) * pct) / 100), base);
      idx.forEach((i, k) => { lines[i].bundleDiscountInr = parts[k]; lines[i].amountInr -= parts[k]; });
    }
    const next = (tiers ?? []).filter((t) => t.minItems > idx.length && t.percentOff > pct).sort((a, b) => a.minItems - b.minItems)[0];
    if (next) bundleHints.push({ studioId: sid, addItems: next.minItems - idx.length, percentOff: next.percentOff });
  }

  // 3. One coupon, on its studio's (listed) items, after bundles.
  let couponError: Priced["couponError"];
  const c = input.coupon;
  if (c) {
    const idx = lines.map((l, i) => (l.studioId === c.studioId && (!c.workshopIds || c.workshopIds.includes(l.workshopId)) ? i : -1)).filter((i) => i >= 0);
    const base = idx.map((i) => lines[i].amountInr);
    const eligible = sum(base);
    if (idx.length === 0) couponError = { code: "coupon_not_for_these_workshops" };
    else if (c.minOrderInr && eligible < c.minOrderInr) couponError = { code: "coupon_min_order", shortByInr: c.minOrderInr - eligible };
    else {
      let off = c.kind === "percent" ? Math.round((eligible * c.value) / 100) : c.value;
      if (c.maxDiscountInr != null) off = Math.min(off, c.maxDiscountInr);
      const parts = spread(Math.min(off, eligible), base);
      idx.forEach((i, k) => { lines[i].couponDiscountInr = parts[k]; lines[i].amountInr -= parts[k]; });
    }
  }

  // 4. Fee on the discounted total, spread across items.
  const amounts = lines.map((l) => l.amountInr);
  const fee = feeOn(sum(amounts), input.feePercent);
  const feeParts = lines.length === 1 ? [fee] : spreadUncapped(fee, amounts);
  lines.forEach((l, i) => { l.feeInr = feeParts[i]; });

  return {
    lines,
    subtotalInr: sum(lines.map((l) => l.listPriceInr)),
    bundleDiscountInr: sum(lines.map((l) => l.bundleDiscountInr)),
    couponDiscountInr: sum(lines.map((l) => l.couponDiscountInr)),
    feeInr: fee,
    totalInr: sum(amounts) + fee,
    couponError,
    bundleHints,
  };
}

/** Like spread(), but parts may exceed their weight (used for the fee, which sits on top of prices). */
function spreadUncapped(total: number, weights: number[]): number[] {
  const W = sum(weights);
  if (total <= 0 || W <= 0) return weights.map(() => 0);
  const raw = weights.map((w) => (total * w) / W);
  const parts = raw.map(Math.floor);
  let left = total - sum(parts);
  const order = raw.map((r, i) => ({ i, frac: r - Math.floor(r) })).sort((a, b) => b.frac - a.frac || a.i - b.i);
  for (let k = 0; left > 0; k = (k + 1) % order.length) { parts[order[k].i] += 1; left -= 1; }
  return parts;
}

/** What the studio receives for a final workshop amount, after cueD's commission (in rupees, 2 decimals). */
export const studioShareOf = (amountInr: number, commissionPercent: number) => Math.round(amountInr * (1 - commissionPercent / 100) * 100) / 100;

/**
 * Payment-gateway transfers: one per studio, with that studio's share of its items' final prices.
 * Used for Razorpay Route `transfers` / Cashfree `order_splits` (several studios in one order, feature E).
 */
export function studioTransfers(lines: PricedLine[], payoutAccounts: Record<string, string | null>, commissionPercent: number) {
  const byStudio = new Map<string, number>();
  for (const l of lines) byStudio.set(l.studioId, (byStudio.get(l.studioId) ?? 0) + l.amountInr);
  return [...byStudio].map(([studioId, amountInr]) => ({
    studioId, account: payoutAccounts[studioId] ?? null, amountInr: studioShareOf(amountInr, commissionPercent),
  }));
}
