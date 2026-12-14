import { describe, expect, it } from "vitest";
import {
  canTakePayments, classWhen, cleanPhone, decisionMessage, nextSession, parseJoin, parsePaymentInfo, parseRegularClass, parseSlots, planOptions,
  regularsDbError, slotClashes, nextBatchDates, batchEndsIn, datesOverlap, slotDays, upiLink, whatsappTo, type RegularSlot,
} from "./regulars";

const STUDIO = "11111111-1111-1111-1111-111111111111";
const CLASS = "66666666-6666-6666-6666-666666666666";
const PRICES = { price_monthly_inr: 3500, price_dropin_inr: 450, trial_price_inr: 0, pack_classes: null, pack_price_inr: null };

describe("parseRegularClass", () => {
  it("cleans a new class and fills defaults", () => {
    const r = parseRegularClass({ title: "  Hip-hop   Foundations ", style: "Hip-hop", price_monthly_inr: "3,500", trial_price_inr: "0", capacity: "25" });
    expect(r).toEqual({ data: {
      title: "Hip-hop Foundations", style: "Hip-hop", level: "Open level", age_group: "adults", teacher_id: null, hall_id: null,
      teacher_name: null, description: null, capacity: 25, price_monthly_inr: 3500, price_dropin_inr: null, trial_price_inr: 0,
      pack_classes: null, pack_price_inr: null, starts_on: null, ends_on: null, status: "active",
    } });
  });
  it("needs a name, a style and a monthly fee", () => {
    expect(parseRegularClass({ style: "Hip-hop", price_monthly_inr: 1 })).toHaveProperty("error");
    expect(parseRegularClass({ title: "A", price_monthly_inr: 1 })).toHaveProperty("error");
    expect(parseRegularClass({ title: "A", style: "B" })).toHaveProperty("error");
    expect(parseRegularClass({ title: "A", style: "B", price_monthly_inr: "12.5" })).toHaveProperty("error");
  });
  it("rejects unknown levels, ages and statuses", () => {
    const base = { title: "A", style: "B", price_monthly_inr: 1 };
    expect(parseRegularClass({ ...base, level: "Pro" })).toHaveProperty("error");
    expect(parseRegularClass({ ...base, age_group: "toddlers" })).toHaveProperty("error");
    expect(parseRegularClass({ ...base, status: "deleted" })).toHaveProperty("error");
    expect(parseRegularClass({ ...base, teacher_id: "nope" })).toHaveProperty("error");
  });
  it("wants both halves of a class pack and sane batch dates", () => {
    const base = { title: "A", style: "B", price_monthly_inr: 1 };
    expect(parseRegularClass({ ...base, pack_classes: "8" })).toHaveProperty("error");
    expect(parseRegularClass({ ...base, pack_classes: "1", pack_price_inr: "500" })).toHaveProperty("error");
    expect(parseRegularClass({ ...base, pack_classes: "8", pack_price_inr: "4000" })).toMatchObject({ data: { pack_classes: 8, pack_price_inr: 4000 } });
    expect(parseRegularClass({ ...base, starts_on: "2027-01-05", ends_on: "2027-01-01" })).toHaveProperty("error");
  });
  it("updates only what was sent", () => {
    expect(parseRegularClass({ status: "full" }, { partial: true })).toEqual({ data: { status: "full" } });
    expect(parseRegularClass({}, { partial: true })).toEqual({ data: {} });
  });
});

describe("parseSlots and slotClashes", () => {
  it("sorts and tidies slots", () => {
    expect(parseSlots([{ weekday: 2, starts: "19:00", duration_minutes: 60 }, { weekday: 0, starts: "7:15", duration_minutes: 90 }]))
      .toEqual({ data: [{ weekday: 0, starts: "07:15", duration_minutes: 90 }, { weekday: 2, starts: "19:00", duration_minutes: 60 }] });
  });
  it("refuses bad, empty and overlapping weeks", () => {
    expect(parseSlots([])).toHaveProperty("error");
    expect(parseSlots([{ weekday: 7, starts: "19:00", duration_minutes: 60 }])).toHaveProperty("error");
    expect(parseSlots([{ weekday: 0, starts: "19:10", duration_minutes: 60 }])).toHaveProperty("error");
    expect(parseSlots([{ weekday: 0, starts: "19:00", duration_minutes: 20 }])).toHaveProperty("error");
    expect(parseSlots([{ weekday: 0, starts: "23:30", duration_minutes: 60 }])).toHaveProperty("error");
    expect(parseSlots([{ weekday: 0, starts: "19:00", duration_minutes: 60 }, { weekday: 0, starts: "19:30", duration_minutes: 60 }])).toHaveProperty("error");
    expect(parseSlots([{ weekday: 0, starts: "19:00", duration_minutes: 60 }, { weekday: 0, starts: "20:00", duration_minutes: 60 }])).toHaveProperty("data");
    expect(parseSlots(Array.from({ length: 15 }, (_, i) => ({ weekday: i % 7, starts: `${6 + Math.floor(i / 7) * 3}:00`, duration_minutes: 60 })))).toHaveProperty("error");
  });
  it("warns about another class in the same hall, or one with no hall", () => {
    const slots: RegularSlot[] = [{ weekday: 5, starts: "17:30", duration_minutes: 60 }];
    const popping = { id: "p", title: "Popping Lab", hall_id: "A", status: "active" as const, slots: [{ weekday: 5, starts: "17:00", duration_minutes: 120 }] };
    expect(slotClashes(slots, "A", [popping])).toEqual([{ slot: 0, title: "Popping Lab" }]);
    expect(slotClashes(slots, "B", [popping])).toEqual([]);
    expect(slotClashes(slots, "B", [{ ...popping, hall_id: null }])).toHaveLength(1);
    expect(slotClashes(slots, "A", [{ ...popping, status: "paused" }])).toEqual([]);
    expect(slotClashes(slots, "A", [popping], "p")).toEqual([]);
  });
  it("ignores a class whose batch doesn't run at the same time", () => {
    const slots: RegularSlot[] = [{ weekday: 5, starts: "17:30", duration_minutes: 60 }];
    const old = { id: "p", title: "Popping Lab", hall_id: "A", status: "active" as const, slots, starts_on: "2026-11-01", ends_on: "2026-11-28" };
    expect(slotClashes(slots, "A", [old], undefined, { starts_on: "2026-11-29", ends_on: "2026-12-26" })).toEqual([]);
    expect(slotClashes(slots, "A", [old], undefined, { starts_on: "2026-11-15", ends_on: null })).toHaveLength(1);
    expect(slotClashes(slots, "A", [{ ...old, starts_on: null, ends_on: null }], undefined, { starts_on: "2027-01-01" })).toHaveLength(1);
  });
});

describe("next batch", () => {
  const today = "2026-12-14";
  it("starts the day after the batch ends and runs as long", () => {
    expect(nextBatchDates({ starts_on: "2026-11-23", ends_on: "2026-12-20" }, today)).toEqual({ starts_on: "2026-12-21", ends_on: "2027-01-17" });
    expect(nextBatchDates({ starts_on: "2026-12-01", ends_on: "2026-12-31" }, today)).toEqual({ starts_on: "2027-01-01", ends_on: "2027-01-31" });
  });
  it("starts today when the batch already ended, and assumes 4 weeks without a start date", () => {
    expect(nextBatchDates({ starts_on: "2026-10-01", ends_on: "2026-10-07" }, today)).toEqual({ starts_on: today, ends_on: "2026-12-20" });
    expect(nextBatchDates({ starts_on: null, ends_on: "2026-12-20" }, today)).toEqual({ starts_on: "2026-12-21", ends_on: "2027-01-17" });
  });
  it("has nothing for an ongoing class", () => {
    expect(nextBatchDates({ starts_on: "2026-01-01", ends_on: null }, today)).toBeNull();
    expect(batchEndsIn({ ends_on: null }, today)).toBeNull();
  });
  it("counts days to the end", () => {
    expect(batchEndsIn({ ends_on: today }, today)).toBe(0);
    expect(batchEndsIn({ ends_on: "2026-12-20" }, today)).toBe(6);
    expect(batchEndsIn({ ends_on: "2026-12-10" }, today)).toBe(-4);
  });
  it("overlaps open-ended ranges", () => {
    expect(datesOverlap({}, { starts_on: "2027-01-01" })).toBe(true);
    expect(datesOverlap({ ends_on: "2026-12-31" }, { starts_on: "2027-01-01" })).toBe(false);
    expect(datesOverlap({ starts_on: "2026-12-31", ends_on: "2026-12-31" }, { starts_on: "2026-12-01", ends_on: "2026-12-31" })).toBe(true);
  });
});

describe("payment details", () => {
  it("accepts UPI and bank details", () => {
    expect(parsePaymentInfo({ payee_name: "DNA", upi_id: " dnadance@okhdfcbank ", bank_account_no: "5020 0123 4567 89", bank_account_no_confirm: "50200123456789", bank_ifsc: "hdfc0001234" }, { studioId: STUDIO }))
      .toEqual({ data: { payee_name: "DNA", upi_id: "dnadance@okhdfcbank", qr_url: null, bank_account_name: null, bank_account_no: "50200123456789", bank_ifsc: "HDFC0001234" } });
  });
  it("refuses bad UPI IDs, IFSCs, mismatched numbers and foreign QR files", () => {
    expect(parsePaymentInfo({ upi_id: "dnadance" }, { studioId: STUDIO })).toHaveProperty("error");
    expect(parsePaymentInfo({ bank_account_no: "50200123456789", bank_ifsc: "HDFC123" }, { studioId: STUDIO })).toHaveProperty("error");
    expect(parsePaymentInfo({ bank_account_no: "50200123456789", bank_account_no_confirm: "50200123456780", bank_ifsc: "HDFC0001234" }, { studioId: STUDIO })).toHaveProperty("error");
    expect(parsePaymentInfo({ bank_account_no: "50200123456789" }, { studioId: STUDIO })).toHaveProperty("error");
    expect(parsePaymentInfo({ qr_url: "https://evil.example/qr.png" }, { studioId: STUDIO })).toHaveProperty("error");
  });
  it("knows when a studio can take payments", () => {
    expect(canTakePayments(null)).toBe(false);
    expect(canTakePayments({ payee_name: "DNA", upi_id: null, qr_url: null, bank_account_name: null, bank_account_no: null, bank_ifsc: null })).toBe(false);
    expect(canTakePayments({ payee_name: null, upi_id: "a@b", qr_url: null, bank_account_name: null, bank_account_no: null, bank_ifsc: null })).toBe(true);
  });
  it("builds a upi:// link with the amount and note", () => {
    expect(upiLink({ upi_id: "dnadance@okhdfcbank", payee_name: "DNA Dance Studio", amount_inr: 3500, note: "CUED-7F3K" }))
      .toBe("upi://pay?pa=dnadance%40okhdfcbank&pn=DNA%20Dance%20Studio&am=3500&tn=CUED-7F3K&cu=INR");
  });
});

describe("joining", () => {
  it("cleans Indian mobile numbers", () => {
    expect(cleanPhone("+91 98450-12345")).toBe("9845012345");
    expect(cleanPhone("09845012345")).toBe("9845012345");
    expect(cleanPhone("12345")).toBeNull();
    expect(cleanPhone("5845012345")).toBeNull();
  });
  it("lists the plans a class offers", () => {
    expect(planOptions(PRICES).map((p) => [p.plan, p.amount_inr])).toEqual([["trial", 0], ["monthly", 3500], ["dropin", 450]]);
    expect(planOptions({ ...PRICES, trial_price_inr: null, price_dropin_inr: null, pack_classes: 8, pack_price_inr: 4000 }).map((p) => p.plan)).toEqual(["monthly", "pack"]);
  });
  it("takes name and phone only, and the amount from the plan (never from the form)", () => {
    expect(parseJoin({ class_id: CLASS, plan: "monthly", name: " Ananya  Rao ", phone: "98450 12345", utr: "4345 1234 5678", amount_inr: 1 }, PRICES))
      .toEqual({ data: { class_id: CLASS, plan: "monthly", name: "Ananya Rao", phone: "9845012345", email: null, utr: "434512345678", amount_inr: 3500 } });
  });
  it("refuses plans the class doesn't offer and bad details", () => {
    expect(parseJoin({ class_id: CLASS, plan: "pack", name: "A", phone: "9845012345" }, PRICES)).toHaveProperty("error");
    expect(parseJoin({ class_id: CLASS, plan: "monthly", name: "", phone: "9845012345" }, PRICES)).toHaveProperty("error");
    expect(parseJoin({ class_id: CLASS, plan: "monthly", name: "A", phone: "123" }, PRICES)).toHaveProperty("error");
    expect(parseJoin({ class_id: "x", plan: "monthly", name: "A", phone: "9845012345" }, PRICES)).toHaveProperty("error");
    expect(parseJoin({ class_id: CLASS, plan: "monthly", name: "A", phone: "9845012345", utr: "12#" }, PRICES)).toHaveProperty("error");
  });
});

describe("schedule helpers", () => {
  const slots: RegularSlot[] = [{ weekday: 2, starts: "19:00", duration_minutes: 60 }, { weekday: 0, starts: "19:00", duration_minutes: 60 }];
  // Sun 13 Dec 2026, 8 PM in Bengaluru
  const sunEvening = Date.parse("2026-12-13T20:00:00+05:30");
  it("names the days", () => expect(slotDays(slots)).toBe("Mon, Wed"));
  it("sums up the week", () => {
    expect(classWhen({ slots })).toBe("Mon, Wed · 7 PM – 8 PM");
    expect(classWhen({ slots: [slots[1], { weekday: 5, starts: "10:30", duration_minutes: 90 }] })).toBe("Mon 7 PM, Sat 10:30 AM");
  });
  it("finds the next class, later today or on a later day", () => {
    expect(nextSession({ slots, starts_on: null, ends_on: null }, sunEvening)).toEqual({ day: "2026-12-14", slot: slots[1] });
    expect(nextSession({ slots, starts_on: null, ends_on: null }, Date.parse("2026-12-14T18:00:00+05:30"))?.day).toBe("2026-12-14");
    expect(nextSession({ slots, starts_on: null, ends_on: null }, Date.parse("2026-12-14T19:30:00+05:30"))?.day).toBe("2026-12-16");
  });
  it("respects the batch dates", () => {
    expect(nextSession({ slots, starts_on: "2027-01-05", ends_on: null }, sunEvening)?.day).toBe("2027-01-06");
    expect(nextSession({ slots, starts_on: null, ends_on: "2026-12-13" }, sunEvening)).toBeNull();
  });
  it("turns database errors into plain words", () => {
    expect(regularsDbError("regular_rate_limit: too many")).toMatchObject({ status: 429, code: "rate_limited" });
    expect(regularsDbError('violates foreign key constraint "regular_enrollments_class_id_fkey"')).toMatchObject({ code: "has_requests" });
    expect(regularsDbError('relation "regular_classes" does not exist')).toMatchObject({ status: 503 });
    expect(regularsDbError("boom")).toMatchObject({ status: 500 });
  });
});

describe("messages to the dancer", () => {
  const e = { name: "Ananya Rao", ref_code: "CUED-7F3K", plan: "monthly" as const, amount_inr: 3500, status: "confirmed", studio_note: null };
  it("confirms a paid plan with the amount and reference", () => {
    expect(decisionMessage(e, "Hip-hop Foundations", "DNA")).toBe("Hi Ananya, DNA here. We've received your ₹3,500 (CUED-7F3K). You're in for Hip-hop Foundations (Monthly). See you in class!");
  });
  it("confirms a free trial and passes on a rejection reason", () => {
    expect(decisionMessage({ ...e, plan: "trial", amount_inr: 0 }, "Kids Hip-hop", "DNA")).toContain("Your trial for Kids Hip-hop is confirmed");
    expect(decisionMessage({ ...e, status: "rejected", studio_note: "Payment not received" }, "X", "DNA")).toContain("We couldn't confirm it: Payment not received.");
  });
  it("links to WhatsApp with the country code", () => {
    expect(whatsappTo("9845012345", "Hi there")).toBe("https://wa.me/919845012345?text=Hi%20there");
  });
});
