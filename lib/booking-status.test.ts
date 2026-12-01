import { describe, expect, it } from "vitest";
import { bookingState, endsAt, fullContact, isBookable, listedForDancers, removeAt, statusPill, withBookingState } from "./booking-status";

const at = (s: string) => Date.parse(s);
// The example from the spec: 2 Dec, 5 to 7 pm Bengaluru time, 30 spots.
const w = { starts_at: "2026-12-02T17:00:00+05:30", duration_minutes: 120, capacity: 30, seats_filled: 12 };

describe("endsAt / removeAt", () => {
  it("ends after the duration and is removed at the next Bengaluru midnight", () => {
    expect(endsAt(w)).toBe(new Date("2026-12-02T19:00:00+05:30").toISOString());
    expect(removeAt(w)).toBe(new Date("2026-12-03T00:00:00+05:30").toISOString());
  });
  it("a class that runs past midnight is removed at the midnight after its end", () => {
    const late = { ...w, starts_at: "2026-12-02T23:00:00+05:30", duration_minutes: 120 };
    expect(endsAt(late)).toBe(new Date("2026-12-03T01:00:00+05:30").toISOString());
    expect(removeAt(late)).toBe(new Date("2026-12-04T00:00:00+05:30").toISOString());
  });
  it("a class ending exactly at midnight stays 'over' for that day", () => {
    const toMidnight = { ...w, starts_at: "2026-12-02T22:00:00+05:30", duration_minutes: 120 };
    expect(removeAt(toMidnight)).toBe(new Date("2026-12-04T00:00:00+05:30").toISOString());
  });
  it("uses Bengaluru days, not UTC days (a 3 am IST class is still the evening before in UTC)", () => {
    const early = { ...w, starts_at: "2026-12-02T03:00:00+05:30", duration_minutes: 60 };
    expect(removeAt(early)).toBe(new Date("2026-12-03T00:00:00+05:30").toISOString());
  });
});

describe("bookingState", () => {
  it.each([
    ["2026-12-01T12:00:00+05:30", "open"],
    ["2026-12-02T16:59:59.999+05:30", "open"],
    ["2026-12-02T17:00:00+05:30", "on_now"], // exactly the start
    ["2026-12-02T18:59:59.999+05:30", "on_now"],
    ["2026-12-02T19:00:00+05:30", "over"], // exactly the end
    ["2026-12-02T23:59:59.999+05:30", "over"],
    ["2026-12-03T00:00:00+05:30", "removed"], // exactly midnight
    ["2026-12-10T10:00:00+05:30", "removed"],
  ])("at %s it is %s", (now, state) => {
    expect(bookingState(w, at(now))).toBe(state);
  });

  it("full before the end, whether or not it has started", () => {
    const full = { ...w, seats_filled: 30 };
    expect(bookingState(full, at("2026-12-01T12:00:00+05:30"))).toBe("full");
    expect(bookingState(full, at("2026-12-02T18:00:00+05:30"))).toBe("full");
    expect(bookingState({ ...w, seats_filled: 31 }, at("2026-12-01T12:00:00+05:30"))).toBe("full");
  });
  it("over and removed win over full", () => {
    const full = { ...w, seats_filled: 30 };
    expect(bookingState(full, at("2026-12-02T19:00:00+05:30"))).toBe("over");
    expect(bookingState(full, at("2026-12-03T00:00:00+05:30"))).toBe("removed");
  });
  it("a workshop with no capacity is never full", () => {
    expect(bookingState({ ...w, capacity: null, seats_filled: 500 }, at("2026-12-01T12:00:00+05:30"))).toBe("open");
    expect(bookingState({ ...w, capacity: 0, seats_filled: 5 }, at("2026-12-02T18:00:00+05:30"))).toBe("on_now");
  });
  it("a class running past midnight is on now after midnight, then over until the next midnight", () => {
    const late = { ...w, starts_at: "2026-12-02T23:00:00+05:30", duration_minutes: 120 };
    expect(bookingState(late, at("2026-12-03T00:30:00+05:30"))).toBe("on_now");
    expect(bookingState(late, at("2026-12-03T01:00:00+05:30"))).toBe("over");
    expect(bookingState(late, at("2026-12-03T23:59:00+05:30"))).toBe("over");
    expect(bookingState(late, at("2026-12-04T00:00:00+05:30"))).toBe("removed");
  });
  it("only open and on now are bookable", () => {
    expect(["open", "on_now", "full", "over", "removed"].filter((s) => isBookable(s as never))).toEqual(["open", "on_now"]);
  });
});

describe("listing helpers", () => {
  const now = at("2026-12-02T20:00:00+05:30");
  const gone = { ...w, starts_at: "2026-12-01T17:00:00+05:30" };
  it("drops removed workshops and keeps over ones", () => {
    expect(listedForDancers([w, gone], now)).toEqual([w]);
  });
  it("adds booking_state and ends_at", () => {
    expect(withBookingState([w], now)[0]).toMatchObject({ booking_state: "over", ends_at: endsAt(w) });
  });
  it("status pill: Live, On now, Full, Over, Hidden", () => {
    expect(statusPill(w, at("2026-12-01T10:00:00+05:30")).label).toBe("Live");
    expect(statusPill(w, at("2026-12-02T17:30:00+05:30")).label).toBe("On now");
    expect(statusPill({ ...w, seats_filled: 30 }, at("2026-12-01T10:00:00+05:30")).label).toBe("Full");
    expect(statusPill(w, now).label).toBe("Over");
    expect(statusPill(w, at("2026-12-09T10:00:00+05:30")).label).toBe("Over");
    expect(statusPill({ ...w, status: "rejected" }, now).label).toBe("Hidden");
  });
});

describe("fullContact", () => {
  const s = { slug: "vins-dance-co", name: "Vins Dance Co" };
  it("WhatsApp first, then phone, then the studio page", () => {
    const wa = fullContact({ ...s, whatsapp: "919000000000", phone: "+919000000000" }, "Meera K.");
    expect(wa.href).toMatch(/^https:\/\/wa\.me\/919000000000\?text=Hi%20Vins%20Dance%20Co/);
    expect(wa.external).toBe(true);
    expect(fullContact({ ...s, phone: "+919000000000" }, "Meera K.")).toEqual({ href: "tel:+919000000000", external: false });
    expect(fullContact(s, "Meera K.")).toEqual({ href: "/studios/vins-dance-co", external: false });
  });
  it("ignores numbers that aren't plain digits", () => {
    expect(fullContact({ ...s, whatsapp: "91 9000", phone: "javascript:alert(1)" }, "A").href).toBe("/studios/vins-dance-co");
  });
});
