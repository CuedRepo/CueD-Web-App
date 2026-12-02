import { describe, expect, it } from "vitest";
import { artistEarningsEstimate, overviewCounts, type WorkshopMoney } from "./artist-dashboard";

const m = (over: Partial<WorkshopMoney> & { workshop_id: string }): WorkshopMoney => ({
  artist_share_percent: 70, paid_inr: 0, at_studio_inr: 0, paid_bookings: 0, at_studio_bookings: 0, cued_bookings: 0, ...over,
});
const w = (id: string, over: Record<string, unknown> = {}) => ({ id, choreographer_name: "Meera K", seats_filled: 0, price_inr: 800, is_sample: false, ...over });

describe("artistEarningsEstimate", () => {
  it("takes each workshop's own share of its paid bookings (default 70%)", () => {
    const e = artistEarningsEstimate([m({ workshop_id: "w1", paid_inr: 8000, paid_bookings: 10, cued_bookings: 10 }), m({ workshop_id: "w2", artist_share_percent: 50, paid_inr: 3000, paid_bookings: 3, cued_bookings: 3 })],
      [w("w1", { seats_filled: 10 }), w("w2", { seats_filled: 3, price_inr: 1000 })], false);
    expect(e.artistInr).toBe(5600 + 1500);
    expect(e.totalInr).toBe(11000);
  });
  it("counts pay-at-studio bookings only while online payment is off", () => {
    const money = [m({ workshop_id: "w1", paid_inr: 1600, at_studio_inr: 2400, paid_bookings: 2, at_studio_bookings: 3, cued_bookings: 5 })];
    const ws = [w("w1", { seats_filled: 5 })];
    expect(artistEarningsEstimate(money, ws, false).artistInr).toBe(1120);
    expect(artistEarningsEstimate(money, ws, true).artistInr).toBe(2800);
  });
  it("adds spots the studio filled by hand at the listed price, but not for free or sample workshops", () => {
    const e = artistEarningsEstimate([m({ workshop_id: "w1", paid_inr: 800, paid_bookings: 1, cued_bookings: 1 }), m({ workshop_id: "w2" }), m({ workshop_id: "w3" })],
      [w("w1", { seats_filled: 4 }), w("w2", { seats_filled: 10, price_inr: 0 }), w("w3", { seats_filled: 10, is_sample: true })], false);
    expect(e.offlineInr).toBe(2400);
    expect(e.artistInr).toBe(Math.round(3200 * 0.7));
  });
  it("is zero with no bookings", () => {
    expect(artistEarningsEstimate([], [], true)).toEqual({ artistInr: 0, totalInr: 0, onlineInr: 0, atStudioInr: 0, offlineInr: 0 });
  });
});

describe("overviewCounts", () => {
  const now = Date.parse("2030-01-01T00:00:00Z");
  const row = (starts_at: string, over: Record<string, unknown> = {}) => ({ starts_at, duration_minutes: 120, seats_filled: 10, capacity: 20, interested: 3, status: "approved", ...over });
  it("adds up upcoming workshops only (hidden and finished ones left out)", () => {
    const c = overviewCounts([row("2030-01-05T10:00:00Z"), row("2030-01-06T10:00:00Z", { capacity: 30, seats_filled: 5 }), row("2029-12-01T10:00:00Z"), row("2030-01-07T10:00:00Z", { status: "rejected" })], 2, now);
    expect(c).toEqual({ upcoming: 2, seatsFilled: 15, seatsTotal: 50, interested: 6, pendingRequests: 2 });
  });
  it("leaves the seat total out when a workshop has no capacity", () => {
    expect(overviewCounts([row("2030-01-05T10:00:00Z", { capacity: null })], 0, now).seatsTotal).toBeNull();
  });
});
