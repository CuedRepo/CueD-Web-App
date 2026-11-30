import { describe, expect, it } from "vitest";
import { revenueWindowStart, shortINR, upcomingFill, weeklyRevenue } from "./analytics";

// Monday 30 Nov 2026, 11am in Bengaluru: the first day of this week.
const NOW = new Date("2026-11-30T05:30:00Z");

describe("weeklyRevenue", () => {
  it("returns 12 Monday-start weeks ending with this week, zeros included", () => {
    const w = weeklyRevenue([], NOW);
    expect(w).toHaveLength(12);
    expect(w[11].week).toBe("2026-11-30");
    expect(w[0].week).toBe("2026-09-14");
    expect(w.every((x) => x.inr === 0 && x.bookings === 0)).toBe(true);
  });

  it("buckets by Bengaluru date, not UTC", () => {
    // 29 Nov 19:00 UTC is still Sunday in UTC (last week), but Monday 30 Nov 00:30 in Bengaluru (this week).
    const w = weeklyRevenue([{ amount_inr: 500, paid_at: "2026-11-29T19:00:00Z", created_at: "2026-11-29T18:00:00Z" }], NOW);
    expect(w[11]).toMatchObject({ week: "2026-11-30", inr: 500, bookings: 1 });
    expect(w[10].inr).toBe(0);
  });

  it("falls back to created_at and ignores rows outside the window", () => {
    const w = weeklyRevenue([
      { amount_inr: 300, paid_at: null, created_at: "2026-11-25T06:00:00Z" },
      { amount_inr: 999, paid_at: "2026-01-01T06:00:00Z", created_at: "2026-01-01T06:00:00Z" },
    ], NOW);
    expect(w[10]).toMatchObject({ week: "2026-11-23", inr: 300, bookings: 1 });
    expect(w.reduce((n, x) => n + x.inr, 0)).toBe(300);
  });
});

describe("revenueWindowStart", () => {
  it("starts a day before the oldest week", () => {
    expect(revenueWindowStart(NOW)).toBe("2026-09-13T00:00:00.000Z");
  });
});

describe("upcomingFill", () => {
  const base = { choreographer_name: "A", title: "T", seats_filled: 3, capacity: 10 };
  it("keeps live future workshops, soonest first", () => {
    const rows = upcomingFill([
      { ...base, id: "later", starts_at: "2026-12-10T12:00:00Z", status: "approved" },
      { ...base, id: "past", starts_at: "2026-11-20T12:00:00Z", status: "approved" },
      { ...base, id: "hidden", starts_at: "2026-12-02T12:00:00Z", status: "rejected" },
      { ...base, id: "soon", starts_at: "2026-12-01T12:00:00Z", status: "approved" },
    ], NOW);
    expect(rows.map((r) => r.id)).toEqual(["soon", "later"]);
  });
});

describe("shortINR", () => {
  it("uses k, L and Cr", () => {
    expect([900, 2500, 10000, 120000, 30000000].map(shortINR)).toEqual(["₹900", "₹2.5k", "₹10k", "₹1.2L", "₹3Cr"]);
  });
});
