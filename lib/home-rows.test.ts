import { describe, expect, it } from "vitest";
import { isLive, liveNow, nearYou, topTrending } from "./home-rows";

const NOW = Date.parse("2026-12-20T12:00:00.000Z");
const at = (h: number) => new Date(NOW + h * 3_600_000).toISOString();
const w = (id: string, startH: number, o: Partial<{ dur: number; seats: number; hearts: number; trending: boolean; studio: string }> = {}) => ({
  id, starts_at: at(startH), duration_minutes: o.dur ?? 120, seats_filled: o.seats ?? 0, interested: o.hearts ?? 0,
  trending: o.trending ?? false, studio: { slug: o.studio ?? "a" },
});

describe("isLive / liveNow", () => {
  it("is live between start and end only", () => {
    expect(isLive(w("x", -1), NOW)).toBe(true);
    expect(isLive(w("x", 1), NOW)).toBe(false);
    expect(isLive(w("x", -3), NOW)).toBe(false);
  });
  it("lists live classes, ending soonest first", () => {
    expect(liveNow([w("late", -0.5), w("soon", -1.5), w("later", 2)], NOW).map((x) => x.id)).toEqual(["soon", "late"]);
  });
});

describe("topTrending", () => {
  it("ranks by bookings, then hearts, and skips ended or quiet ones", () => {
    const out = topTrending([w("hearts", 5, { hearts: 9 }), w("booked", 30, { seats: 4 }), w("ended", -5, { seats: 20 }), w("quiet", 2), w("more", 10, { seats: 7 })], NOW);
    expect(out.map((x) => x.id)).toEqual(["more", "booked", "hearts"]);
  });
  it("keeps at most 5", () => {
    expect(topTrending(Array.from({ length: 8 }, (_, i) => w(`w${i}`, i + 1, { seats: i + 1 })), NOW)).toHaveLength(5);
  });
});

describe("nearYou", () => {
  const studios = [{ slug: "near", lat: 12.935, lng: 77.62 }, { slug: "far", lat: 13.1, lng: 77.6 }, { slug: "nopin", lat: null, lng: null }];
  const here = { lat: 12.93, lng: 77.62 };
  it("shows workshops within 10 km, nearest first", () => {
    const r = nearYou([w("f", 1, { studio: "far" }), w("n2", 5, { studio: "near" }), w("n1", 1, { studio: "near" }), w("x", 1, { studio: "nopin" })], studios, here, NOW);
    expect(r.within).toBe(true);
    expect(r.items.map((x) => x.id)).toEqual(["n1", "n2"]);
  });
  it("falls back to the nearest ones when nothing is close", () => {
    const r = nearYou([w("f", 1, { studio: "far" })], studios, here, NOW);
    expect(r.within).toBe(false);
    expect(r.items.map((x) => x.id)).toEqual(["f"]);
  });
});
