import { describe, expect, it } from "vitest";
import { parseTiers, priceNow, tierNote, tiersFromForm, tierUrgent } from "./price-tiers";

const JAN1 = Date.parse("2027-01-01T10:00:00+05:30");
const tiers = [
  { label: "Early bird", price_inr: 850, seats: 10 },
  { label: "Phase 2", price_inr: 950, until: "2027-01-05" },
];

describe("priceNow", () => {
  it("uses the first tier that holds, then the next, then the regular price", () => {
    expect(priceNow({ price_inr: 1100, price_tiers: tiers, seats_filled: 6 }, JAN1)).toMatchObject({ price: 850, seatsLeft: 4, next: { label: "Phase 2", price: 950 } });
    expect(priceNow({ price_inr: 1100, price_tiers: tiers, seats_filled: 10 }, JAN1)).toMatchObject({ price: 950, tier: { label: "Phase 2" }, next: { label: "Regular", price: 1100 } });
    expect(priceNow({ price_inr: 1100, price_tiers: tiers, seats_filled: 10 }, Date.parse("2027-01-05T23:30:00+05:30")).price).toBe(950);
    expect(priceNow({ price_inr: 1100, price_tiers: tiers, seats_filled: 10 }, Date.parse("2027-01-06T00:01:00+05:30"))).toMatchObject({ price: 1100, tier: null });
  });
  it("skips a later tier that has already run out", () => {
    const t = [{ label: "Early bird", price_inr: 800, until: "2027-01-02" }, { label: "Phase 2", price_inr: 900, seats: 5 }];
    expect(priceNow({ price_inr: 1000, price_tiers: t, seats_filled: 7 }, JAN1).next).toEqual({ label: "Regular", price: 1000 });
  });
  it("is the plain price without tiers, and ignores junk", () => {
    expect(priceNow({ price_inr: 900 }, JAN1)).toMatchObject({ price: 900, tier: null });
    expect(priceNow({ price_inr: null, price_tiers: "x" }, JAN1).price).toBeNull();
    expect(parseTiers([{ price_inr: -1 }, null, { price_inr: "700" }])).toEqual([{ label: "Early bird", price_inr: 700 }]);
  });
});

describe("tierNote", () => {
  it("says the tier, its limit and the next price", () => {
    expect(tierNote(priceNow({ price_inr: 1100, price_tiers: tiers, seats_filled: 4 }, JAN1), JAN1)).toBe("Early bird · 6 left · then ₹950");
    expect(tierNote(priceNow({ price_inr: 1100, price_tiers: tiers, seats_filled: 6 }, JAN1), JAN1)).toBe("Only 4 left at this price · then ₹950");
    expect(tierNote(priceNow({ price_inr: 1100, price_tiers: tiers, seats_filled: 0 }, JAN1), JAN1)).toBe("Early bird · first 10 · then ₹950");
    expect(tierNote(priceNow({ price_inr: 1100, price_tiers: tiers, seats_filled: 12 }, JAN1), JAN1)).toBe("Phase 2 till 5 Jan · then ₹1,100");
    const JAN4 = Date.parse("2027-01-04T10:00:00+05:30");
    const p4 = priceNow({ price_inr: 1100, price_tiers: tiers, seats_filled: 12 }, JAN4);
    expect(tierUrgent(p4, JAN4)).toBe(true);
    expect(tierNote(p4, JAN4)).toBe("Phase 2 ends tomorrow · then ₹1,100");
    expect(tierNote(priceNow({ price_inr: 900 }, JAN1))).toBeNull();
  });
});

describe("tiersFromForm", () => {
  it("reads the rows, and leaves the column alone without them", () => {
    expect(tiersFromForm({ price_inr: "1000" })).toBeUndefined();
    expect(tiersFromForm({ tier_price_1: "850", tier_seats_1: "10", tier_label_1: "", tier_price_2: "950", tier_until_2: "2027-01-05" })).toEqual({
      tiers: [{ label: "Early bird", price_inr: 850, seats: 10 }, { label: "Phase 2", price_inr: 950, until: "2027-01-05" }],
    });
    expect(tiersFromForm({ had_tiers: "1", tier_price_1: "" })).toEqual({ tiers: null });
  });
  it("refuses rows it can't use", () => {
    expect(tiersFromForm({ tier_seats_1: "10" })).toHaveProperty("error");
    expect(tiersFromForm({ tier_price_1: "850" })).toHaveProperty("error");
    expect(tiersFromForm({ tier_price_1: "8.5", tier_seats_1: "3" })).toHaveProperty("error");
  });
});
