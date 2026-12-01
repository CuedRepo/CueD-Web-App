import { describe, expect, it } from "vitest";
import { offlineSpots, parseSharePercent, splitEarnings, type EarningBooking } from "./earnings";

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

describe("Vins Dance Co example", () => {
  // Vins's three listings: a guest masterclass on its own 60/40 split, the other two on the studio default (70/30).
  const bookings = [
    ...Array.from({ length: 57 }, () => b("masterclass", 1500, "paid", "Visiting artist")),
    ...Array.from({ length: 22 }, () => b("heels", 900, "paid", "Meera K.")),
    ...Array.from({ length: 10 }, () => b("dancehall", 700, "paid", "Tara N.")),
    ...Array.from({ length: 6 }, () => b("dancehall", 700, "test", "Tara N.")),
  ];
  const share = (id: string) => (id === "masterclass" ? 60 : 70);
  it("splits each workshop by its own percentage and adds up exactly", () => {
    const e = splitEarnings(bookings, share, true);
    expect(e).toMatchObject({ totalInr: 116500, onlineInr: 112300, atStudioInr: 4200, artistInr: 51300 + 13860 + 7840, studioInr: 34200 + 5940 + 3360 });
    expect(e.artistInr + e.studioInr).toBe(e.totalInr);
    expect(e.artistPercent).toBe(63);
    expect(e.byArtist.map((a) => [a.name, a.artistInr])).toEqual([["Visiting artist", 51300], ["Meera K.", 13860], ["Tara N.", 7840]]);
  });
  it("leaves out pay-at-studio bookings when test bookings are off", () => {
    expect(splitEarnings(bookings, share, false)).toMatchObject({ totalInr: 112300, atStudioInr: 0, artistInr: 51300 + 13860 + 4900 });
  });
});

describe("spots sold outside cueD", () => {
  const ws = [
    { id: "w1", choreographer_name: "Rohan D.", seats_filled: 20, price_inr: 1200, is_sample: false },
    { id: "w2", choreographer_name: "Aarav S.", seats_filled: 50, price_inr: 1000, is_sample: true },
    { id: "w3", choreographer_name: "Kabir R.", seats_filled: 5, price_inr: 0, is_sample: false },
    { id: "w4", choreographer_name: "Tara N.", seats_filled: 2, price_inr: 700, is_sample: false },
  ];
  it("counts spots filled minus cueD bookings, skipping sample and free workshops", () => {
    expect(offlineSpots(ws, new Map([["w1", 3], ["w4", 2]]))).toEqual([{ workshop_id: "w1", artist: "Rohan D.", spots: 17, price_inr: 1200 }]);
  });
  it("adds them to the split, shown separately", () => {
    const e = splitEarnings([b("w1", 1200, "paid", "Rohan D.")], () => 70, true, [{ workshop_id: "w1", artist: "Rohan D.", spots: 17, price_inr: 1200 }]);
    expect(e).toMatchObject({ totalInr: 21600, onlineInr: 1200, offlineInr: 20400, offlineSpots: 17, artistInr: 15120, studioInr: 6480 });
    expect(e.byArtist[0]).toEqual({ name: "Rohan D.", artistInr: 15120, totalInr: 21600, bookings: 18 });
  });
});
