import { NextResponse } from "next/server";
import { getAdminSupabase } from "@/lib/admin";
import { verifyWebhookSignature } from "@/lib/razorpay";
import { notifyDancerOfBooking, notifyStudioOfBooking } from "@/lib/notify";
import { trackBookingConfirmed } from "@/lib/track-server";

/**
 * Backup confirmation from Razorpay (payment.captured / order.paid), so a booking is still
 * confirmed if the dancer closes the page right after paying. Set RAZORPAY_WEBHOOK_SECRET.
 */
export async function POST(request: Request) {
  const raw = await request.text();
  if (!verifyWebhookSignature(raw, request.headers.get("x-razorpay-signature") ?? "")) {
    return NextResponse.json({ error: "Bad signature" }, { status: 401 });
  }
  const event = JSON.parse(raw) as { event: string; payload?: { payment?: { entity?: { id: string; order_id: string; status: string } } } };
  const payment = event.payload?.payment?.entity;
  if ((event.event === "payment.captured" || event.event === "order.paid") && payment?.order_id) {
    const db = getAdminSupabase();
    const { data: booking } = (await db?.from("bookings").select("id").eq("provider_order_id", payment.order_id).maybeSingle()) ?? { data: null };
    if (db && booking) {
      const { data: settled } = await db.rpc("settle_booking", { p_booking: booking.id, p_status: "paid", p_payment: payment.id });
      if (settled) await Promise.all([notifyStudioOfBooking(booking.id), notifyDancerOfBooking(booking.id), trackBookingConfirmed(booking.id, "razorpay_webhook")]);
    }
  }
  return NextResponse.json({ ok: true });
}
