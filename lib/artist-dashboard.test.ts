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
    expect(e.offlineSpots).toBe(3);
    expect(e.artistInr).toBe(Math.round(3200 * 0.7));
  });
  it("is zero with no bookings", () => {
    expect(artistEarningsEstimate([], [], true)).toEqual({ artistInr: 0, totalInr: 0, onlineInr: 0, atStudioInr: 0, offlineInr: 0, offlineSpots: 0 });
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

describe("chart data", async () => {
  const { earningsByStudio, pastTurnout, topSongs, weeklyShare, registrationsFromDays } = await import("./artist-dashboard");
  const now = Date.parse("2030-02-01T00:00:00Z");
  const ws = (id: string, song: string, starts_at: string, seats_filled: number, capacity: number | null, studio = "Vins", over: Record<string, unknown> = {}) => ({
    id, title: song || "Untitled", song, choreographer_name: "Meera K", starts_at, duration_minutes: 120, seats_filled, capacity, price_inr: 800,
    is_sample: false, status: "approved", studio: { name: studio, slug: studio.toLowerCase() }, ...over,
  });
  const list = [
    ws("a", "Levitating", "2030-01-05T11:00:00Z", 38, 40),
    ws("b", "levitating ", "2030-01-19T11:00:00Z", 30, 40, "Rtribe"),
    ws("c", "Kesariya", "2030-01-12T11:00:00Z", 40, 40, "Rtribe"),
    ws("d", "Calm Down", "2030-01-10T11:00:00Z", 12, 30),
    ws("e", "Sample song", "2030-01-11T11:00:00Z", 60, 60, "Vins", { is_sample: true }),
    ws("f", "Future song", "2030-03-01T11:00:00Z", 50, 60),
    ws("g", "Hidden", "2030-01-08T11:00:00Z", 50, 60, "Vins", { status: "rejected" }),
  ];
  it("ranks the top songs by best turnout, merging the same song in any case", () => {
    const top = topSongs(list, now);
    expect(top.map((s) => s.song)).toEqual(["Kesariya", "levitating", "Calm Down"]);
    expect(top[1]).toMatchObject({ times: 2, best: 38, bestCapacity: 40, avgFillPercent: 85, studios: ["Vins", "Rtribe"] });
    expect(topSongs(list, now, 1)).toHaveLength(1);
  });
  it("lists past turnout newest first, leaving out samples, hidden and upcoming workshops", () => {
    expect(pastTurnout(list, now).map((r) => r.id)).toEqual(["b", "c", "d", "a"]);
    expect(pastTurnout(list, now)[0]).toMatchObject({ name: "levitating", filled: 30, capacity: 40 });
  });
  it("splits the estimated share by studio", () => {
    const money = [m({ workshop_id: "a", paid_inr: 8000, cued_bookings: 10 }), m({ workshop_id: "c", artist_share_percent: 50, paid_inr: 4000, cued_bookings: 5 })];
    const rows = earningsByStudio(money, [list[0], list[2]].map((w) => ({ ...w, seats_filled: w.id === "a" ? 10 : 5 })), false);
    expect(rows).toEqual([{ name: "Vins", artistInr: 5600, totalInr: 8000, bookings: 10 }, { name: "Rtribe", artistInr: 2000, totalInr: 4000, bookings: 5 }]);
  });
  it("puts each day's share in its week, and only counts pay-at-studio money while payment is off", () => {
    const days = [{ workshop_id: "a", day: "2030-01-28", paid_inr: 1000, at_studio_inr: 500, bookings: 3 }, { workshop_id: "a", day: "2030-01-01", paid_inr: 800, at_studio_inr: 0, bookings: 1 }];
    const money = [m({ workshop_id: "a", artist_share_percent: 60 })];
    const weeks = weeklyShare(days, money, false, new Date(now), 4);
    expect(weeks).toHaveLength(4);
    expect(weeks[3]).toMatchObject({ week: "2030-01-28", inr: 600 });
    // 1 Jan is outside the 4-week window, so only the late-January week counts: (1000 + 500) x 60%.
    expect(weekly(weeklyShare(days, money, true, new Date(now), 4))).toBe(900);
    expect(weekly(weeklyShare(days, money, true, new Date(now), 6))).toBe(900 + 480);
    function weekly(w: { inr: number }[]) { return w.reduce((n, x) => n + x.inr, 0); }
  });
  it("draws the registrations line from daily totals", () => {
    const pts = registrationsFromDays([{ workshop_id: "a", day: "2030-01-02", paid_inr: 0, at_studio_inr: 0, bookings: 2 }, { workshop_id: "a", day: "2030-01-04", paid_inr: 0, at_studio_inr: 0, bookings: 1 }, { workshop_id: "z", day: "2030-01-03", paid_inr: 0, at_studio_inr: 0, bookings: 9 }],
      { id: "a", starts_at: "2030-01-05T11:00:00Z", created_at: "2030-01-01T10:00:00Z" }, new Date(now));
    expect(pts.map((p) => p.total)).toEqual([0, 2, 2, 3, 3]);
  });
});
