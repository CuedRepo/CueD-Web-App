import { startBooking } from "@/lib/bookings";
import { clientFor, fail, ok, preflight, readJson } from "@/lib/api";
import { platformOf } from "@/lib/auth";

export const OPTIONS = preflight;

/**
 * POST /api/v1/bookings  { workshop_id, name, phone, email, age, accept_policy } — no sign-in needed. Studio logins get 403.
 * Optional coupon_code (one per booking; errors like 400 coupon_expired with a message to show).
 * 409 already_booked when this email or phone already has a seat in the workshop; 409 full when it is full.
 * accept_policy must be true (the dancer ticked "I agree" to the studio's refund policy), else 400 policy_not_accepted.
 * Apps send `X-Client-Platform: android` or `ios` so the admin overview can split bookings by app.
 * Returns mode "cashfree" or "razorpay" with checkout options (web JS or the Android/iOS SDK),
 * "test" (payments not set up for this studio yet), "free", or "preview" (no database).
 */
export async function POST(req: Request) {
  const b = await readJson<{ workshop_id: string; name: string; phone: string; email: string; age: number; source: string; accept_policy: boolean; coupon_code: string }>(req);
  const source = platformOf(req, b.source);
  if (b.accept_policy !== true) {
    // Android/iOS builds released before the refund policy don't send the field yet, so a missing field is let through for them.
    // TODO: make accept_policy required for apps too once the next Android/iOS release (with the policy tick) is out.
    if (b.accept_policy === undefined && (source === "android" || source === "ios")) {
      console.warn(`[bookings] ${source} booking without accept_policy (old app build)`);
    } else {
      return fail(400, "policy_not_accepted", "Please tick the box to agree to the studio's refund policy.");
    }
  }
  // Signed-in dancers (cookie or Bearer token) get the booking on their profile; guests are fine too.
  const db = await clientFor(req);
  const userId = db ? (await db.auth.getUser()).data.user?.id ?? null : null;
  // Studio logins can't book classes (their own or another studio's); booking needs a dancer account.
  if (db && userId) {
    const { data: p } = await db.from("profiles").select("role").eq("id", userId).maybeSingle();
    if (p?.role === "studio") return fail(403, "studio_cannot_book", "Studio accounts can't book workshops. Sign out and book with a dancer account.");
  }
  const r = await startBooking({ workshopId: b.workshop_id, name: b.name, phone: b.phone, email: b.email, age: b.age, userId, source, acceptPolicy: b.accept_policy === true, couponCode: b.coupon_code ?? null });
  if (!r.ok) return fail(r.status, r.code, r.message);
  return ok({ mode: r.mode, booking_id: r.bookingId ?? null, amount_inr: r.amount_inr ?? null, list_price_inr: r.list_price_inr ?? null, coupon_discount_inr: r.coupon_discount_inr ?? 0, fee_inr: r.fee_inr ?? null, total_inr: r.total_inr ?? null, razorpay: r.razorpay ?? null, cashfree: r.cashfree ?? null }, 201);
}
