import { describe, expect, it } from "vitest";
import { bundlePercent, feeOn, priceOrder, spread, studioTransfers, type CouponRule } from "./pricing";

const FEE = 2.5;
const coupon = (over: Partial<CouponRule> = {}): CouponRule => ({
  id: "c1", studioId: "X", kind: "percent", value: 20, maxDiscountInr: null, minOrderInr: null, workshopIds: null, ...over,
});
const addsUp = (p: ReturnType<typeof priceOrder>) => {
  expect(p.lines.reduce((n, l) => n + l.amountInr + l.feeInr, 0)).toBe(p.totalInr);
  for (const l of p.lines) expect(l.listPriceInr - l.bundleDiscountInr - l.couponDiscountInr).toBe(l.amountInr);
};

describe("single workshop", () => {
  it("no discount: fee is 2.5% rounded up, same as before coupons", () => {
    const p = priceOrder({ items: [{ workshopId: "w1", studioId: "X", priceInr: 900 }], feePercent: FEE });
    expect(p.lines[0].amountInr).toBe(900);
    expect(p.feeInr).toBe(23); // 22.5 -> 23
    expect(p.totalInr).toBe(923);
    addsUp(p);
  });

  it("free workshop: no fee", () => {
    const p = priceOrder({ items: [{ workshopId: "w1", studioId: "X", priceInr: 0 }], feePercent: FEE });
    expect(p.totalInr).toBe(0);
  });

  it("20% off with a ₹150 cap on ₹1,000 gives ₹150 off, fee on ₹850", () => {
    const p = priceOrder({ items: [{ workshopId: "w1", studioId: "X", priceInr: 1000 }], coupon: coupon({ maxDiscountInr: 150 }), feePercent: FEE });
    expect(p.couponDiscountInr).toBe(150);
    expect(p.lines[0].amountInr).toBe(850);
    expect(p.feeInr).toBe(feeOn(850, FEE)); // 21.25 -> 22
    expect(p.feeInr).toBe(22);
    expect(p.totalInr).toBe(872);
    addsUp(p);
  });

  it("flat coupon never takes the price below ₹0", () => {
    const p = priceOrder({ items: [{ workshopId: "w1", studioId: "X", priceInr: 300 }], coupon: coupon({ kind: "flat", value: 500 }), feePercent: FEE });
    expect(p.lines[0].amountInr).toBe(0);
    expect(p.couponDiscountInr).toBe(300);
    expect(p.feeInr).toBe(0);
  });

  it("minimum order: says how much more is needed", () => {
    const p = priceOrder({ items: [{ workshopId: "w1", studioId: "X", priceInr: 700 }], coupon: coupon({ minOrderInr: 1000 }), feePercent: FEE });
    expect(p.couponError).toEqual({ code: "coupon_min_order", shortByInr: 300 });
    expect(p.couponDiscountInr).toBe(0);
  });

  it("coupon limited to other workshops doesn't apply", () => {
    const p = priceOrder({ items: [{ workshopId: "w1", studioId: "X", priceInr: 700 }], coupon: coupon({ workshopIds: ["w9"] }), feePercent: FEE });
    expect(p.couponError?.code).toBe("coupon_not_for_these_workshops");
  });
});

describe("several workshops", () => {
  it("a coupon from studio X doesn't discount studio Y's items", () => {
    const p = priceOrder({
      items: [{ workshopId: "a", studioId: "X", priceInr: 800 }, { workshopId: "b", studioId: "Y", priceInr: 900 }],
      coupon: coupon({ value: 10 }), feePercent: FEE,
    });
    expect(p.lines[0].couponDiscountInr).toBe(80);
    expect(p.lines[1].couponDiscountInr).toBe(0);
    addsUp(p);
  });

  it("2 workshops from a studio with a '2 for 10%' tier: each line 10% off, fee on the discounted sum", () => {
    const p = priceOrder({
      items: [{ workshopId: "a", studioId: "X", priceInr: 800 }, { workshopId: "b", studioId: "X", priceInr: 900 }],
      bundleTiers: { X: [{ minItems: 2, percentOff: 10 }, { minItems: 3, percentOff: 15 }] }, feePercent: FEE,
    });
    expect(p.lines.map((l) => l.bundleDiscountInr)).toEqual([80, 90]);
    expect(p.bundleDiscountInr).toBe(170);
    expect(p.feeInr).toBe(feeOn(1530, FEE));
    expect(p.bundleHints).toEqual([{ studioId: "X", addItems: 1, percentOff: 15 }]);
    addsUp(p);
  });

  it("each studio's bundle applies only to its own items; coupon applies after the bundle", () => {
    const p = priceOrder({
      items: [
        { workshopId: "a", studioId: "X", priceInr: 700 }, { workshopId: "b", studioId: "X", priceInr: 700 },
        { workshopId: "c", studioId: "Y", priceInr: 1000 },
      ],
      bundleTiers: { X: [{ minItems: 2, percentOff: 10 }], Y: [{ minItems: 2, percentOff: 20 }] },
      coupon: coupon({ kind: "flat", value: 101 }), feePercent: FEE,
    });
    expect(p.lines.map((l) => l.bundleDiscountInr)).toEqual([70, 70, 0]);
    expect(p.lines[0].couponDiscountInr + p.lines[1].couponDiscountInr).toBe(101); // odd rupee spread exactly
    expect(p.lines[2].couponDiscountInr).toBe(0);
    expect(p.bundleHints).toEqual([{ studioId: "Y", addItems: 1, percentOff: 20 }]);
    addsUp(p);
  });

  it("rounding: rows always add up to the order total", () => {
    for (const prices of [[333, 333, 334], [799, 1], [1, 1, 1], [1499, 650, 999]]) {
      const p = priceOrder({
        items: prices.map((priceInr, i) => ({ workshopId: `w${i}`, studioId: "X", priceInr })),
        bundleTiers: { X: [{ minItems: 2, percentOff: 7 }] }, coupon: coupon({ value: 13, maxDiscountInr: 211 }), feePercent: FEE,
      });
      addsUp(p);
      expect(p.lines.reduce((n, l) => n + l.feeInr, 0)).toBe(p.feeInr);
    }
  });

  it("transfer list: one entry per studio with its share after commission", () => {
    const p = priceOrder({
      items: [{ workshopId: "a", studioId: "X", priceInr: 800 }, { workshopId: "b", studioId: "X", priceInr: 900 }, { workshopId: "c", studioId: "Y", priceInr: 1000 }],
      bundleTiers: { X: [{ minItems: 2, percentOff: 10 }] }, feePercent: FEE,
    });
    expect(studioTransfers(p.lines, { X: "acc_X", Y: "acc_Y" }, 10)).toEqual([
      { studioId: "X", account: "acc_X", amountInr: 1377 }, // (720 + 810) * 0.9
      { studioId: "Y", account: "acc_Y", amountInr: 900 },
    ]);
  });
});

describe("helpers", () => {
  it("spread never gives an item more than its weight and always adds up", () => {
    expect(spread(10, [1, 1, 100])).toEqual([0, 0, 10]);
    expect(spread(3, [1, 1, 1])).toEqual([1, 1, 1]);
    expect(spread(5, [2, 2])).toEqual([2, 2]); // capped at the total of the weights
  });
  it("best bundle tier wins", () => {
    expect(bundlePercent([{ minItems: 2, percentOff: 10 }, { minItems: 3, percentOff: 15 }], 4)).toBe(15);
    expect(bundlePercent([{ minItems: 2, percentOff: 10 }], 1)).toBe(0);
  });
});
