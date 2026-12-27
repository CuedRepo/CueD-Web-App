import { describe, expect, it } from "vitest";
import { hasLiveSeats, isAlmostFull, seatHtml, seatSubject, seatsLeft, type SeatWorkshop } from "./seat-alerts";

const NOW = Date.parse("2026-12-22T08:00:00Z");
const w = (more: Partial<SeatWorkshop> = {}): SeatWorkshop => ({
  id: "w1", title: "Workshop", choreographer_name: "Raghav Nevatia", song: "Jhak Maar Ke", starts_at: "2027-01-09T11:30:00Z",
  price_inr: 999, external_source: null, studio: { slug: "dna", name: "DNA", area: "HSR" }, capacity: 40, seats_filled: 36, ...more,
});

describe("almost full", () => {
  it("only trusts live seat counts: cueD bookings and Rtribe", () => {
    expect(hasLiveSeats(w())).toBe(true);
    expect(hasLiveSeats(w({ external_source: "rtribe" }))).toBe(true);
    for (const s of ["vins", "danceinn", "dna"]) expect(hasLiveSeats(w({ external_source: s }))).toBe(false);
    expect(hasLiveSeats(w({ capacity: null }))).toBe(false);
    expect(seatsLeft(w({ external_source: "dna" }))).toBeNull();
  });
  it("is at most 5 left (or a fifth of a big room), at least half taken, not sold out, not starting within 3 hours", () => {
    expect(isAlmostFull(w(), NOW)).toBe(true); // 4 of 40 left
    expect(isAlmostFull(w({ seats_filled: 30 }), NOW)).toBe(false); // 10 left
    expect(isAlmostFull(w({ capacity: 60, seats_filled: 48 }), NOW)).toBe(true); // 12 of 60
    expect(isAlmostFull(w({ capacity: 6, seats_filled: 2 }), NOW)).toBe(false); // small room, barely booked
    expect(isAlmostFull(w({ seats_filled: 40 }), NOW)).toBe(false); // sold out
    expect(isAlmostFull(w({ starts_at: "2026-12-22T10:00:00Z" }), NOW)).toBe(false);
    expect(isAlmostFull(w({ external_source: "vins" }), NOW)).toBe(false);
  });
  it("writes the subject and email", () => {
    expect(seatSubject([w()])).toBe("Only 4 spots left: Raghav Nevatia at DNA");
    expect(seatSubject([w(), w({ id: "w2" })])).toBe("2 workshops are almost full");
    const html = seatHtml([w({ seats_filled: 39 })], "https://www.getcued.in", "00000000-0000-0000-0000-000000000000");
    expect(html).toContain("Only 1 spot left");
    expect(html).toContain("https://www.getcued.in/w/w1");
    expect(html).toContain("/unsubscribe?t=");
  });
});

describe("Good Move seats", () => {
  it("counts Good Move's ticket counts as live", () => {
    expect(hasLiveSeats(w({ external_source: "goodmove" }))).toBe(true);
  });
});
