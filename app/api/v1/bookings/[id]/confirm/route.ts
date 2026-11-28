import { confirmBooking } from "@/lib/bookings";
import { fail, ok, preflight, readJson } from "@/lib/api";

export const OPTIONS = preflight;

/**
 * POST /api/v1/bookings/{id}/confirm
 * After Razorpay success send { razorpay_order_id, razorpay_payment_id, razorpay_signature }.
 * For "test" or "free" bookings send {}.
 */
export async function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const body = await readJson<{ razorpay_order_id: string; razorpay_payment_id: string; razorpay_signature: string }>(req);
  const r = await confirmBooking((await params).id, body);
  return r.ok ? ok({ status: r.status }) : fail(r.status, r.code, r.message);
}
