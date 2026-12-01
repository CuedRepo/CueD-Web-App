import { describe, expect, it } from "vitest";
import { parseSharePercent, splitEarnings, type EarningBooking } from "./earnings";

const b = (workshop_id: string, amount_inr: number, status = "paid", artist = "Meera K."): EarningBooking => ({ workshop_id, amount_inr, status, artist });

describe("splitEarnings", () => {
  it("gives 70% to the artist and 30% to the studio by default", () => {
    const e = splitEarnings([b("w1", 1000), b("w1", 500)], () => 70, false);
    expect(e).toMatchObject({ totalInr: 1500, artistInr: 1050, studioInr: 450, artistPercent: 70, onlineInr: 1500, atStudioInr: 0 });
  });
  it("uses each workshop's own split and keeps artist + studio equal to the total", () => {
    const e = splitEarnings([b("w1", 999), b("w2", 333, "paid", "Aarav S.")], (id) => (id === "w2" ? 50 : 70), false);
    expect(e.artistInr).toBe(699 + 167);
    expect(e.artistInr + e.studioInr).toBe(1332);
    expect(e.byArtist).toEqual([
      { name: "Meera K.", artistInr: 699, totalInr: 999, bookings: 1 },
      { name: "Aarav S.", artistInr: 167, totalInr: 333, bookings: 1 },
    ]);
  });
  it("counts pay-at-studio bookings only while test bookings are on", () => {
    const list = [b("w1", 600), b("w1", 400, "test")];
    expect(splitEarnings(list, () => 70, true)).toMatchObject({ totalInr: 1000, onlineInr: 600, atStudioInr: 400, artistInr: 700 });
    expect(splitEarnings(list, () => 70, false)).toMatchObject({ totalInr: 600, atStudioInr: 0, artistInr: 420 });
  });
  it("handles 0% and 100% and an empty list", () => {
    expect(splitEarnings([b("w1", 800)], () => 0, false)).toMatchObject({ artistInr: 0, studioInr: 800 });
    expect(splitEarnings([b("w1", 800)], () => 100, false)).toMatchObject({ artistInr: 800, studioInr: 0 });
    expect(splitEarnings([], () => 70, true)).toMatchObject({ totalInr: 0, artistPercent: null, byArtist: [] });
  });
});

describe("parseSharePercent", () => {
  it("reads whole percentages 0-100", () => {
    expect(parseSharePercent("70")).toBe(70);
    expect(parseSharePercent(" 65 % ")).toBe(65);
    expect(parseSharePercent(0)).toBe(0);
    expect(parseSharePercent("100")).toBe(100);
    expect(parseSharePercent("")).toBeNull();
    expect(parseSharePercent(null)).toBeNull();
  });
  it("refuses anything else", () => {
    for (const v of ["101", "-5", "70.5", "abc"]) expect(parseSharePercent(v)).toBe(false);
  });
});
