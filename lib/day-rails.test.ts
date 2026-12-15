import { describe, expect, it } from "vitest";
import { byDay, dayTitle } from "./day-rails";

describe("dayTitle", () => {
  const today = "2026-12-18"; // a Friday
  it("names today and tomorrow", () => {
    expect(dayTitle("2026-12-18", today)).toBe("Today");
    expect(dayTitle("2026-12-19", today)).toBe("Tomorrow");
  });
  it("uses the weekday's name after that", () => {
    expect(dayTitle("2026-12-20", today)).toBe("Sunday");
    expect(dayTitle("2026-12-16", today)).toBe("Wednesday");
  });
});

describe("byDay", () => {
  it("groups by the day in India, earliest first", () => {
    const list = [
      { id: "sun", starts_at: "2026-12-20T05:30:00Z" },
      { id: "sat-late", starts_at: "2026-12-19T19:00:00Z" }, // 00:30 Sunday in India
      { id: "sat", starts_at: "2026-12-19T10:00:00Z" },
    ];
    expect(byDay(list).map(([d, ws]) => [d, ws.map((w) => w.id)])).toEqual([
      ["2026-12-19", ["sat"]],
      ["2026-12-20", ["sun", "sat-late"]],
    ]);
  });
});
