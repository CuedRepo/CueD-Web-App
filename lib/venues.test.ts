import { describe, expect, it } from "vitest";
import {
  copyMondayToWeekdays, fmtClock, freeWindows, hoursSummary, isWholeDays, parseBlock, validateWeek, weekdayOf, windowRange, type Busy, type HallHours,
} from "./venues";

const hallA = { id: "hA", studio_id: "s1" };
const hallB = { id: "hB", studio_id: "s1" };
const at = (day: string, hm: string) => new Date(`${day}T${hm}:00+05:30`).toISOString();
// 2030-01-05 is a Saturday, 2030-01-06 a Sunday, 2030-01-07 a Monday.
const SAT = "2030-01-05", SUN = "2030-01-06", MON = "2030-01-07";
const weekend: HallHours[] = [{ weekday: 5, opens: "10:00", closes: "20:00" }, { weekday: 6, opens: "10:00", closes: "20:00" }];
const early = Date.parse("2029-12-01T00:00:00Z");
const ranges = (d: { windows: { start: string; end: string }[] }) => d.windows.map(windowRange);

describe("weekdays and clocks", () => {
  it("counts Monday as 0", () => {
    expect(weekdayOf(MON)).toBe(0);
    expect(weekdayOf(SAT)).toBe(5);
    expect(weekdayOf(SUN)).toBe(6);
  });
  it("formats times simply", () => {
    expect(fmtClock("10:00")).toBe("10 AM");
    expect(fmtClock("13:30")).toBe("1:30 PM");
    expect(fmtClock("24:00")).toBe("12 AM");
    expect(fmtClock("12:00")).toBe("12 PM");
  });
});

describe("validateWeek", () => {
  it("accepts and sorts a week, with two ranges on a day and ranges that touch", () => {
    const r = validateWeek([{ weekday: 0, opens: "18:00", closes: "22:00" }, { weekday: 0, opens: "07:00", closes: "18:00" }, { weekday: 6, opens: "10:00:00", closes: "24:00" }]);
    expect(r).toEqual({ data: [{ weekday: 0, opens: "07:00", closes: "18:00" }, { weekday: 0, opens: "18:00", closes: "22:00" }, { weekday: 6, opens: "10:00", closes: "24:00" }] });
  });
  it("refuses overlaps, backwards ranges, odd minutes and bad weekdays", () => {
    expect(validateWeek([{ weekday: 1, opens: "10:00", closes: "14:00" }, { weekday: 1, opens: "13:00", closes: "16:00" }])).toHaveProperty("error");
    expect(validateWeek([{ weekday: 1, opens: "14:00", closes: "10:00" }])).toHaveProperty("error");
    expect(validateWeek([{ weekday: 1, opens: "10:15", closes: "12:00" }])).toHaveProperty("error");
    expect(validateWeek([{ weekday: 7, opens: "10:00", closes: "12:00" }])).toHaveProperty("error");
    expect(validateWeek("nope")).toHaveProperty("error");
    expect(validateWeek([])).toEqual({ data: [] });
  });
  it("copies Monday to Tuesday–Friday and leaves the weekend", () => {
    const week = copyMondayToWeekdays([{ weekday: 0, opens: "18:00", closes: "22:00" }, { weekday: 2, opens: "07:00", closes: "09:00" }, ...weekend]);
    expect(week.filter((h) => h.weekday <= 4).map((h) => h.weekday)).toEqual([0, 1, 2, 3, 4]);
    expect(week.every((h) => h.weekday >= 5 || h.opens === "18:00")).toBe(true);
    expect(week.filter((h) => h.weekday >= 5)).toHaveLength(2);
  });
  it("summarises the week", () => {
    expect(hoursSummary(weekend)).toBe("Sat, Sun 10 AM–8 PM");
    expect(hoursSummary([])).toBe("Closed every day");
  });
});

describe("parseBlock", () => {
  it("blocks a whole day midnight to midnight IST", () => {
    const r = parseBlock({ date: SAT, reason: " Diwali " });
    expect(r).toEqual({ data: { starts_at: at(SAT, "00:00"), ends_at: at(SUN, "00:00"), reason: "Diwali" } });
    if ("data" in r) expect(isWholeDays(r.data)).toBe(true);
  });
  it("blocks part of a day, and refuses backwards or half-given times", () => {
    expect(parseBlock({ date: SAT, from: "14:00", to: "16:00" })).toMatchObject({ data: { starts_at: at(SAT, "14:00"), ends_at: at(SAT, "16:00"), reason: null } });
    expect(parseBlock({ date: SAT, from: "16:00", to: "14:00" })).toHaveProperty("error");
    expect(parseBlock({ date: SAT, from: "16:00" })).toHaveProperty("error");
    expect(parseBlock({ date: "" })).toHaveProperty("error");
  });
});

describe("freeWindows", () => {
  it("returns the open hours of each day, and nothing on closed days", () => {
    const r = freeWindows(hallA, weekend, [], [], SAT, 3, { now: early });
    expect(r.map((d) => d.day)).toEqual([SAT, SUN, MON]);
    expect(ranges(r[0])).toEqual(["10 AM – 8 PM"]);
    expect(r[0].windows[0].minutes).toBe(600);
    expect(r[2].windows).toEqual([]);
  });
  it("leaves out a blocked day", () => {
    const blocked = parseBlock({ date: SAT });
    if (!("data" in blocked)) throw new Error("bad block");
    const r = freeWindows(hallA, weekend, [blocked.data], [], SAT, 2, { now: early });
    expect(r[0].windows).toEqual([]);
    expect(ranges(r[1])).toEqual(["10 AM – 8 PM"]);
  });
  it("cuts out a workshop in the hall, and a part-day block", () => {
    const busy: Busy[] = [{ hall_id: "hA", studio_id: "s1", starts_at: at(SAT, "12:00"), ends_at: at(SAT, "14:00") }];
    const blocks: Busy[] = [{ starts_at: at(SAT, "17:00"), ends_at: at(SAT, "18:00") }];
    const r = freeWindows(hallA, weekend, blocks, busy, SAT, 1, { now: early });
    expect(ranges(r[0])).toEqual(["10 AM – 12 PM", "2 PM – 5 PM", "6 PM – 8 PM"]);
  });
  it("joins ranges that touch exactly, and keeps two ranges a day apart", () => {
    const touching: HallHours[] = [{ weekday: 0, opens: "07:00", closes: "12:00" }, { weekday: 0, opens: "12:00", closes: "15:00" }];
    expect(ranges(freeWindows(hallA, touching, [], [], MON, 1, { now: early })[0])).toEqual(["7 AM – 3 PM"]);
    const two: HallHours[] = [{ weekday: 0, opens: "07:00", closes: "10:00" }, { weekday: 0, opens: "18:00", closes: "22:00" }];
    expect(ranges(freeWindows(hallA, two, [], [], MON, 1, { now: early })[0])).toEqual(["7 AM – 10 AM", "6 PM – 10 PM"]);
  });
  it("lets busy times that touch a window's edge leave the rest whole", () => {
    const busy: Busy[] = [{ hall_id: "hA", starts_at: at(SAT, "08:00"), ends_at: at(SAT, "10:00") }, { hall_id: "hA", starts_at: at(SAT, "20:00"), ends_at: at(SAT, "22:00") }];
    expect(ranges(freeWindows(hallA, weekend, [], busy, SAT, 1, { now: early })[0])).toEqual(["10 AM – 8 PM"]);
  });
  it("drops windows under an hour and snaps to half hours", () => {
    const busy: Busy[] = [
      { hall_id: "hA", starts_at: at(SAT, "10:45"), ends_at: at(SAT, "13:10") }, // leaves 10:00–10:45 (too short), then 13:30 on
      { hall_id: "hA", starts_at: at(SAT, "14:00"), ends_at: at(SAT, "19:15") }, // leaves 13:30–14:00 (too short) and 19:30–20:00 (too short)
    ];
    expect(freeWindows(hallA, weekend, [], busy, SAT, 1, { now: early })[0].windows).toEqual([]);
  });
  it("cuts what already started to the next half hour", () => {
    const r = freeWindows(hallA, weekend, [], [], SAT, 1, { now: Date.parse(at(SAT, "15:10")) });
    expect(ranges(r[0])).toEqual(["3:30 PM – 8 PM"]);
    expect(freeWindows(hallA, weekend, [], [], SAT, 1, { now: Date.parse(at(SAT, "19:20")) })[0].windows).toEqual([]);
  });
  it("counts a workshop with no hall as busy for every hall of a two-hall studio, and not for other studios", () => {
    const busy: Busy[] = [
      { hall_id: null, studio_id: "s1", starts_at: at(SAT, "11:00"), ends_at: at(SAT, "13:00") },
      { hall_id: null, studio_id: "s2", starts_at: at(SAT, "15:00"), ends_at: at(SAT, "17:00") },
      { hall_id: "hB", studio_id: "s1", starts_at: at(SAT, "16:00"), ends_at: at(SAT, "18:00") },
    ];
    expect(ranges(freeWindows(hallA, weekend, [], busy, SAT, 1, { now: early })[0])).toEqual(["10 AM – 11 AM", "1 PM – 8 PM"]);
    expect(ranges(freeWindows(hallB, weekend, [], busy, SAT, 1, { now: early })[0])).toEqual(["10 AM – 11 AM", "1 PM – 4 PM", "6 PM – 8 PM"]);
  });
  it("handles a day open until midnight", () => {
    const late: HallHours[] = [{ weekday: 5, opens: "18:00", closes: "24:00" }];
    expect(ranges(freeWindows(hallA, late, [], [], SAT, 1, { now: early })[0])).toEqual(["6 PM – 12 AM"]);
  });
});
