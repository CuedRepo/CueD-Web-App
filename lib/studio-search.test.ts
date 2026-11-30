import { describe, expect, it } from "vitest";
import { byName, distanceKm, distanceLabel, matchesStudio, nearest } from "./studio-search";

const indira = { name: "Test Studio · Indiranagar", area: "Indiranagar", address: "100 Feet Rd, HAL 2nd Stage", lat: 12.9719, lng: 77.6412 };
const kora = { name: "Vins Dance Co", area: "Koramangala", address: null, lat: 12.9352, lng: 77.6245 };
const nopin = { name: "dna", area: null, address: null, lat: null, lng: null };

describe("matchesStudio", () => {
  it("searches name, area and address, every word, any case", () => {
    expect(matchesStudio(indira, "indira")).toBe(true);
    expect(matchesStudio(indira, "100 feet")).toBe(true);
    expect(matchesStudio(kora, "KORAMANGALA vins")).toBe(true);
    expect(matchesStudio(kora, "vins whitefield")).toBe(false);
    expect(matchesStudio(nopin, "")).toBe(true);
  });
});

describe("distances", () => {
  it("works out km between two pins", () => {
    expect(distanceKm(indira, kora)).toBeCloseTo(4.6, 0);
    expect(distanceKm(kora, kora)).toBe(0);
  });
  it("labels them simply", () => {
    expect(distanceLabel(0.34)).toBe("350 m away");
    expect(distanceLabel(1.234)).toBe("1.2 km away");
    expect(distanceLabel(14.6)).toBe("15 km away");
  });
  it("sorts studios with a pin nearest first and leaves out the rest", () => {
    const r = nearest([indira, nopin, kora], { lat: 12.934, lng: 77.62 });
    expect(r.map((s) => s.name)).toEqual(["Vins Dance Co", "Test Studio · Indiranagar"]);
  });
  it("sorts A to Z ignoring case", () => {
    expect([kora, nopin, indira].sort(byName).map((s) => s.name)).toEqual(["dna", "Test Studio · Indiranagar", "Vins Dance Co"]);
  });
});
