import "server-only";
import { createHmac, timingSafeEqual } from "node:crypto";

const APP_ID = process.env.CASHFREE_APP_ID;
const SECRET = process.env.CASHFREE_SECRET_KEY;
const ENV = process.env.CASHFREE_ENV === "production" ? "production" : "sandbox";
const BASE = ENV === "production" ? "https://api.cashfree.com/pg" : "https://sandbox.cashfree.com/pg";
const API_VERSION = "2023-08-01";

export const cashfreeConfigured = Boolean(APP_ID && SECRET);
export const cashfreeMode = ENV;

const headers = () => ({
  "content-type": "application/json",
  "x-client-id": APP_ID!,
  "x-client-secret": SECRET!,
  "x-api-version": API_VERSION,
});

/** Creates a Cashfree order. With a vendor id, Easy Split sends the studio's share to that vendor. */
export async function createCashfreeOrder(opts: {
  orderId: string; amountInr: number; vendorId: string | null; feePercent: number;
  customer: { id: string; name: string; email: string; phone: string }; note: string;
}) {
  const body: Record<string, unknown> = {
    order_id: opts.orderId,
    order_amount: opts.amountInr,
    order_currency: "INR",
    order_note: opts.note.slice(0, 200),
    customer_details: { customer_id: opts.customer.id, customer_name: opts.customer.name, customer_email: opts.customer.email, customer_phone: opts.customer.phone.slice(-10) },
  };
  if (opts.vendorId) {
    body.order_splits = [{ vendor_id: opts.vendorId, percentage: 100 - opts.feePercent }];
  }
  const res = await fetch(`${BASE}/orders`, { method: "POST", headers: headers(), body: JSON.stringify(body) });
  if (!res.ok) throw new Error(`Cashfree order failed: ${res.status} ${await res.text()}`);
  return (await res.json()) as { order_id: string; payment_session_id: string; order_amount: number };
}

/** Asks Cashfree whether the order is paid. Used to confirm instead of trusting the browser or app. */
export async function cashfreeOrderPaid(orderId: string): Promise<{ paid: boolean; paymentId: string | null }> {
  const res = await fetch(`${BASE}/orders/${encodeURIComponent(orderId)}/payments`, { headers: headers(), cache: "no-store" });
  if (!res.ok) return { paid: false, paymentId: null };
  const payments = (await res.json()) as { cf_payment_id: string | number; payment_status: string }[];
  const ok = payments.find((p) => p.payment_status === "SUCCESS");
  return { paid: Boolean(ok), paymentId: ok ? String(ok.cf_payment_id) : null };
}

/** Checks x-webhook-signature: base64(HMAC-SHA256(timestamp + rawBody, secret key)). */
export function verifyCashfreeWebhook(rawBody: string, timestamp: string, signature: string) {
  if (!SECRET || !timestamp || !signature) return false;
  const expected = createHmac("sha256", SECRET).update(timestamp + rawBody).digest("base64");
  const a = Buffer.from(expected), b = Buffer.from(signature);
  return a.length === b.length && timingSafeEqual(a, b);
}
