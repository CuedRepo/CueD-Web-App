import { describe, expect, it } from "vitest";
import { weekRows } from "./day-rails";

// Week of Mon 14 – Sun 20 Dec 2026. Times are UTC; India is 5:30 ahead.
const w = (id: string, starts_at: string) => ({ id, starts_at });
const ids = (rows: ReturnType<typeof weekRows<{ id: string; starts_at: string }>>) =>
  rows.map((r) => [r.part, r.items.map((x) => x.id)]);

describe("weekRows", () => {
  it("puts Monday to Friday together, then Saturday, then Sunday", () => {
    const list = [w("tue", "2026-12-15T10:00:00Z"), w("fri", "2026-12-18T12:00:00Z"), w("sat", "2026-12-19T10:00:00Z"), w("sun", "2026-12-20T05:00:00Z")];
    expect(ids(weekRows(list, "2026-12-15"))).toEqual([["weekdays", ["tue", "fri"]], ["sat", ["sat"]], ["sun", ["sun"]]]);
  });

  it("uses the day in India: Friday 7 pm UTC is Saturday there", () => {
    expect(ids(weekRows([w("late-fri", "2026-12-18T19:00:00Z")], "2026-12-15"))).toEqual([["sat", ["late-fri"]]]);
  });

  it("leaves out empty rows", () => {
    expect(ids(weekRows([w("sun", "2026-12-20T05:00:00Z")], "2026-12-15"))).toEqual([["sun", ["sun"]]]);
    expect(weekRows([], "2026-12-15")).toEqual([]);
  });

  it("gives each row its dates and marks the one with today", () => {
    const rows = weekRows([w("tue", "2026-12-15T10:00:00Z"), w("sat", "2026-12-19T10:00:00Z")], "2026-12-19");
    expect(rows.map((r) => [r.title, r.first, r.last, r.today])).toEqual([
      ["Mon – Fri", "2026-12-14", "2026-12-18", false],
      ["Saturday", "2026-12-19", "2026-12-19", true],
    ]);
  });
});
