import { describe, expect, it } from "vitest";
import { declineReason, effectiveStatus, parseRequestInput, requestDbError, validateRequest } from "./requests";
import type { HallHours } from "./venues";

const hall = { id: "hA", studio_id: "s1" };
const SAT = "2030-01-05"; // a Saturday
const at = (hm: string, day = SAT) => new Date(`${day}T${hm}:00+05:30`).toISOString();
const weekend: HallHours[] = [{ weekday: 5, opens: "10:00", closes: "20:00" }, { weekday: 6, opens: "10:00", closes: "20:00" }];
const now = Date.parse("2029-12-01T00:00:00Z");
const base = { hall, hours: weekend, busy: [], mine: [], now, starts_at: at("12:00"), duration_minutes: 120 };

describe("validateRequest", () => {
  it("accepts a time inside the open hours, including one that ends exactly at closing", () => {
    expect(validateRequest(base)).toBeNull();
    expect(validateRequest({ ...base, starts_at: at("18:00"), duration_minutes: 120 })).toBeNull();
    expect(validateRequest({ ...base, starts_at: at("10:00"), duration_minutes: 360 })).toBeNull();
  });
  it("refuses times outside the hours, on closed days, or running past closing", () => {
    expect(validateRequest({ ...base, starts_at: at("09:00") })).toMatch(/open hours/);
    expect(validateRequest({ ...base, starts_at: at("19:00"), duration_minutes: 120 })).toMatch(/open hours/);
    expect(validateRequest({ ...base, starts_at: at("12:00", "2030-01-07") })).toMatch(/open hours/); // Monday
  });
  it("refuses the past, odd starts and odd lengths", () => {
    expect(validateRequest({ ...base, now: Date.parse(at("13:00")) })).toMatch(/future/);
    expect(validateRequest({ ...base, starts_at: at("12:15") })).toMatch(/half past/);
    expect(validateRequest({ ...base, duration_minutes: 45 })).toMatch(/1 to 6 hours/);
    expect(validateRequest({ ...base, duration_minutes: 390 })).toMatch(/1 to 6 hours/);
  });
  it("refuses overlaps with busy times, but not times that only touch them", () => {
    const busy = [{ hall_id: "hA", starts_at: at("13:00"), ends_at: at("15:00") }];
    expect(validateRequest({ ...base, busy })).toMatch(/isn't free/);
    expect(validateRequest({ ...base, busy, starts_at: at("11:00"), duration_minutes: 120 })).toBeNull();
    expect(validateRequest({ ...base, busy, starts_at: at("15:00"), duration_minutes: 60 })).toBeNull();
    // A workshop with no hall at the same studio counts too.
    expect(validateRequest({ ...base, busy: [{ hall_id: null, studio_id: "s1", starts_at: at("12:30"), ends_at: at("13:30") }] })).toMatch(/isn't free/);
  });
  it("keeps to 5 pending per artist, 2 per studio, and no repeats", () => {
    const req = (studio_id: string, hm: string, hall_id = "hX") => ({ studio_id, hall_id, starts_at: at(hm), duration_minutes: 60 });
    expect(validateRequest({ ...base, mine: [req("s1", "10:00", "hA")].map((r) => ({ ...r, starts_at: at("12:00"), duration_minutes: 120 })) })).toMatch(/already asked/);
    expect(validateRequest({ ...base, mine: [req("s1", "10:00"), req("s1", "11:00")] })).toMatch(/2 requests waiting with one studio/);
    expect(validateRequest({ ...base, mine: [req("s2", "10:00"), req("s3", "10:00"), req("s4", "10:00"), req("s5", "10:00"), req("s6", "10:00")] })).toMatch(/5 requests/);
    expect(validateRequest({ ...base, mine: [req("s1", "10:00"), req("s2", "10:00")] })).toBeNull();
  });
  it("refuses a hidden hall", () => {
    expect(validateRequest({ ...base, hall: { ...hall, active: false } })).toMatch(/isn't taking requests/);
  });
});

describe("request inputs, statuses and errors", () => {
  it("parses the Venues form (date + time in IST) and the API (ISO)", () => {
    const r = parseRequestInput({ hall_id: "11111111-1111-1111-1111-111111111111", date: SAT, time: "12:00", duration_minutes: "120", song: " Song ", suggested_price_inr: "800", max_slots: "" });
    expect(r).toEqual({ data: { hall_id: "11111111-1111-1111-1111-111111111111", starts_at: at("12:00"), duration_minutes: 120, song: "Song", suggested_price_inr: 800, max_slots: null, note: null } });
    expect(parseRequestInput({ hall_id: "x", starts_at: at("12:00"), duration_minutes: 60 })).toHaveProperty("error");
    expect(parseRequestInput({ hall_id: "11111111-1111-1111-1111-111111111111", starts_at: at("12:00"), duration_minutes: 75 })).toHaveProperty("error");
    expect(parseRequestInput({ hall_id: "11111111-1111-1111-1111-111111111111", starts_at: at("12:00"), duration_minutes: 60, max_slots: "0" })).toHaveProperty("error");
  });
  it("counts a pending request in the past as expired", () => {
    expect(effectiveStatus({ status: "pending", starts_at: at("12:00") }, Date.parse(at("12:00")))).toBe("expired");
    expect(effectiveStatus({ status: "pending", starts_at: at("12:00") }, now)).toBe("pending");
    expect(effectiveStatus({ status: "declined", starts_at: at("12:00") }, Date.parse(at("13:00")))).toBe("declined");
  });
  it("explains database refusals and decline reasons", () => {
    expect(requestDbError("request_studio_limit: ...")).toMatch(/2 requests/);
    expect(requestDbError("request_limit: ...")).toMatch(/5 requests/);
    expect(requestDbError("request_busy: ...")).toMatch(/isn't free/);
    expect(declineReason({ reply_pick: "Hall not free then" })).toBe("Hall not free then");
    expect(declineReason({ reply_pick: "Hall not free then", reply: "Renovating" })).toBe("Renovating");
    expect(declineReason({})).toBe("");
  });
});
