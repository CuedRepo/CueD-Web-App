import { describe, expect, it } from "vitest";
import { matchesRegistration, registrationTimeline, workshopStats, type StatBooking } from "./studio-stats";
import { defaultWorkshop, pickerOrder } from "./dashboard-order";

const NOW = new Date("2026-12-10T06:30:00Z"); // 10 Dec, noon in Bengaluru
const b = (created_at: string, extra: Partial<StatBooking> = {}): StatBooking =>
  ({ amount_inr: 500, status: "paid", source: "web", created_at, checked_in_at: null, coupon_discount_inr: 0, ...extra });

describe("registrationTimeline", () => {
  it("runs from the publish day to today, adding up bookings and filling quiet days", () => {
    const t = registrationTimeline(["2026-12-07T05:00:00Z", "2026-12-07T09:00:00Z", "2026-12-09T05:00:00Z"], "2026-12-06T04:00:00Z", "2026-12-20T05:30:00Z", NOW);
    expect(t.map((p) => [p.day, p.total, p.added])).toEqual([
      ["2026-12-06", 0, 0], ["2026-12-07", 2, 2], ["2026-12-08", 2, 0], ["2026-12-09", 3, 1], ["2026-12-10", 3, 0],
    ]);
  });
  it("stops at the start date once the workshop has happened", () => {
    const t = registrationTimeline(["2026-12-02T05:00:00Z"], "2026-12-01T04:00:00Z", "2026-12-03T05:30:00Z", NOW);
    expect(t.map((p) => p.day)).toEqual(["2026-12-01", "2026-12-02", "2026-12-03"]);
  });
  it("uses Bengaluru dates (a booking at 11pm IST counts that day)", () => {
    const t = registrationTimeline(["2026-12-07T17:30:00Z"], "2026-12-07T00:00:00Z", "2026-12-20T05:30:00Z", NOW);
    expect(t.find((p) => p.added)?.day).toBe("2026-12-07");
  });
});

describe("workshopStats", () => {
  it("splits paid, pay-at-studio, coupons, check-ins and sources", () => {
    const s = workshopStats({ starts_at: "2026-12-20T05:30:00Z", seats_filled: 4, capacity: 10, interested: 7 }, [
      b("2026-12-07T05:00:00Z"),
      b("2026-12-07T06:00:00Z", { status: "test", source: "android" }),
      b("2026-12-08T06:00:00Z", { coupon_discount_inr: 100, amount_inr: 400, checked_in_at: "2026-12-20T05:00:00Z" }),
      b("2026-12-09T06:00:00Z", { source: "ios", amount_inr: 0 }),
    ], "2026-12-06T00:00:00Z", NOW);
    expect(s).toMatchObject({ registrations: 4, filled: 4, capacity: 10, fillPercent: 40, paidInr: 900, testCount: 1, testInr: 500, interested: 7, checkedIn: 1, couponUses: 1, couponInr: 100, sources: { web: 2, android: 1, ios: 1 } });
  });
});

describe("registration search", () => {
  const r = { name: "Asha Rao", email: "asha@example.com", phone: "+91 98765 43210", ticket_code: "ABCD234567" };
  it("matches name, email, ticket and phone digits", () => {
    for (const q of ["asha", "EXAMPLE.com", "abcd 2345", "43210", ""]) expect(matchesRegistration(r, q)).toBe(true);
    expect(matchesRegistration(r, "zz")).toBe(false);
    expect(matchesRegistration(r, "98")).toBe(false); // too few digits to search a phone
  });
});

describe("workshop pickers", () => {
  const ws = [
    { id: "past", starts_at: "2026-12-05T05:30:00Z", status: "approved" },
    { id: "later", starts_at: "2026-12-25T05:30:00Z", status: "approved" },
    { id: "next", starts_at: "2026-12-12T05:30:00Z", status: "approved" },
  ];
  it("lists upcoming first (soonest first), then past (newest first)", () => {
    expect(pickerOrder(ws, NOW.getTime()).map((w) => w.id)).toEqual(["next", "later", "past"]);
  });
  it("defaults to the next upcoming workshop", () => {
    expect(defaultWorkshop(ws, NOW.getTime())).toBe("next");
  });
});
