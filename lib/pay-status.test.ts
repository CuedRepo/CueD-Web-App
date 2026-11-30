import { describe, expect, it } from "vitest";
import { payStatus } from "./pay-status";

describe("payStatus", () => {
  it("shows test bookings as Pay at studio while test bookings are on", () => {
    expect(payStatus({ status: "test", amount_inr: 500 }, true)).toEqual({ label: "Pay at studio", tone: "due" });
  });
  it("shows them as Test once test bookings are off", () => {
    expect(payStatus({ status: "test", amount_inr: 500 }, false)).toEqual({ label: "Test", tone: "off" });
  });
  it("shows free and paid bookings as before", () => {
    expect(payStatus({ status: "paid", amount_inr: 0 }, true).label).toBe("Free");
    expect(payStatus({ status: "paid", amount_inr: 700 }, true).label).toBe("Paid");
    expect(payStatus({ status: "paid" }, false).label).toBe("Paid");
  });
});
