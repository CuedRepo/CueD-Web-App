import { NextResponse } from "next/server";
import { getAdminSupabase } from "@/lib/admin";
import { verifyCashfreeWebhook } from "@/lib/cashfree";
import { notifyDancerOfBooking, notifyStudioOfBooking } from "@/lib/notify";
import { trackBookingConfirmed } from "@/lib/track-server";

/** Backup confirmation from Cashfree (PAYMENT_SUCCESS_WEBHOOK), in case the dancer closes the page after paying. */
export async function POST(request: Request) {
  const raw = await request.text();
  const ok = verifyCashfreeWebhook(raw, request.headers.get("x-webhook-timestamp") ?? "", request.headers.get("x-webhook-signature") ?? "");
  if (!ok) return NextResponse.json({ error: "Bad signature" }, { status: 401 });
  const event = JSON.parse(raw) as { type: string; data?: { order?: { order_id: string }; payment?: { cf_payment_id: string | number; payment_status: string } } };
  const orderId = event.data?.order?.order_id;
  if (event.type === "PAYMENT_SUCCESS_WEBHOOK" && orderId && event.data?.payment?.payment_status === "SUCCESS") {
    const db = getAdminSupabase();
    const { data: booking } = (await db?.from("bookings").select("id").eq("provider_order_id", orderId).maybeSingle()) ?? { data: null };
    if (db && booking) {
      const { data: settled } = await db.rpc("settle_booking", { p_booking: booking.id, p_status: "paid", p_payment: String(event.data.payment.cf_payment_id) });
      if (settled) await Promise.all([notifyStudioOfBooking(booking.id), notifyDancerOfBooking(booking.id), trackBookingConfirmed(booking.id, "cashfree_webhook")]);
    }
  }
  return NextResponse.json({ ok: true });
}
