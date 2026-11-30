import { describe, expect, it } from "vitest";
import { avgFillPercent } from "./analytics";
import { workshopLine } from "./format";
import { phoneKey, sameDancer } from "./same-dancer";
import { checkInOpen, checkInOpensAt } from "./tickets";

describe("avgFillPercent", () => {
  it("is spots filled over spots offered, skipping workshops with no capacity", () => {
    // Test Studio on 30 Nov: 5/5, 0/12, 2/2 → 7/19 = 37% (admin used to say 67%).
    expect(avgFillPercent([{ seats_filled: 5, capacity: 5 }, { seats_filled: 0, capacity: 12 }, { seats_filled: 2, capacity: 2 }, { seats_filled: 9, capacity: null }])).toBe(37);
  });
  it("never goes over 100% for a workshop that was overfilled", () => {
    expect(avgFillPercent([{ seats_filled: 15, capacity: 12 }])).toBe(100);
  });
  it("is null when nothing has a capacity", () => {
    expect(avgFillPercent([])).toBeNull();
    expect(avgFillPercent([{ seats_filled: 3, capacity: null }])).toBeNull();
  });
});

describe("workshopLine", () => {
  it("drops the song when it repeats the title", () => {
    expect(workshopLine({ title: "QA Paid Workshop", song: "QA Paid Workshop" })).toBe("QA Paid Workshop");
    expect(workshopLine({ title: "Bollywood basics", song: "Kala Chashma" })).toBe("Bollywood basics · ♪ Kala Chashma");
    expect(workshopLine({ title: "Heels", song: null })).toBe("Heels");
  });
});

describe("sameDancer", () => {
  const a = { email: "QA.Guest@example.com ", phone: "+91 90000 11111" };
  it("matches the same email in any case, or the same 10-digit phone", () => {
    expect(sameDancer(a, { email: "qa.guest@example.com", phone: "8000000000" })).toBe(true);
    expect(sameDancer(a, { email: "other@example.com", phone: "9000011111" })).toBe(true);
    expect(phoneKey("+91-90000-11111")).toBe("9000011111");
  });
  it("doesn't match different dancers or half-typed phones", () => {
    expect(sameDancer(a, { email: "other@example.com", phone: "8000000000" })).toBe(false);
    expect(sameDancer({ email: "x@example.com", phone: "123" }, { email: "y@example.com", phone: "123" })).toBe(false);
  });
});

describe("check-in window", () => {
  const starts = "2026-12-13T13:30:00Z"; // 13 Dec, 7pm IST
  it("opens 4 hours before the start", () => {
    expect(checkInOpensAt(starts)).toBe("2026-12-13T09:30:00.000Z");
    expect(checkInOpen(starts, Date.parse("2026-11-30T16:46:00Z"))).toBe(false); // the QA run checked in 13 days early
    expect(checkInOpen(starts, Date.parse("2026-12-13T09:29:00Z"))).toBe(false);
    expect(checkInOpen(starts, Date.parse("2026-12-13T09:30:00Z"))).toBe(true);
    expect(checkInOpen(starts, Date.parse("2026-12-13T16:00:00Z"))).toBe(true); // late arrivals still fine
  });
});
