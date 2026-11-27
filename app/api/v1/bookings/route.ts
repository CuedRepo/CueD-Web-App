import { startBooking } from "@/lib/bookings";
import { clientFor, fail, ok, preflight, readJson } from "@/lib/api";
import { platformOf } from "@/lib/auth";

export const OPTIONS = preflight;

/**
 * POST /api/v1/bookings  { workshop_id, name, phone, email, age } — no sign-in needed.
 * Apps send `X-Client-Platform: android` or `ios` so the admin overview can split bookings by app.
 * Returns mode "cashfree" or "razorpay" with checkout options (web JS or the Android/iOS SDK),
 * "test" (payments not set up for this studio yet), "free", or "preview" (no database).
 */
export async function POST(req: Request) {
  const b = await readJson<{ workshop_id: string; name: string; phone: string; email: string; age: number; source: string }>(req);
  // Signed-in dancers (cookie or Bearer token) get the booking on their profile; guests are fine too.
  const db = await clientFor(req);
  const userId = db ? (await db.auth.getUser()).data.user?.id ?? null : null;
  const r = await startBooking({ workshopId: b.workshop_id, name: b.name, phone: b.phone, email: b.email, age: b.age, userId, source: platformOf(req, b.source) });
  if (!r.ok) return fail(r.status, r.code, r.message);
  return ok({ mode: r.mode, booking_id: r.bookingId ?? null, amount_inr: r.amount_inr ?? null, fee_inr: r.fee_inr ?? null, total_inr: r.total_inr ?? null, razorpay: r.razorpay ?? null, cashfree: r.cashfree ?? null }, 201);
}
