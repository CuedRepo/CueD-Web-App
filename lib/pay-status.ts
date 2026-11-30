// How a confirmed booking's payment reads on dashboards, check-in lists and the dancer's own bookings.
// Safe to import anywhere: the caller passes whether test bookings are on (lib/bookings.ts, server only).

export type PayStatus = { label: string; tone: "live" | "off" | "due" };

/**
 * "Free", "Paid", or for a test booking (no money taken online): "Pay at studio" while the live site runs
 * with test bookings on (ALLOW_TEST_BOOKINGS=true, until online payments go live), otherwise "Test".
 */
export function payStatus(b: { status: string; amount_inr?: number }, testBookingsOn: boolean): PayStatus {
  if (b.status === "test") return testBookingsOn ? { label: "Pay at studio", tone: "due" } : { label: "Test", tone: "off" };
  if (b.amount_inr === 0) return { label: "Free", tone: "live" };
  return { label: "Paid", tone: "live" };
}
