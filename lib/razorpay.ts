import "server-only";
import { createHmac, timingSafeEqual } from "node:crypto";

const KEY_ID = process.env.RAZORPAY_KEY_ID;
const KEY_SECRET = process.env.RAZORPAY_KEY_SECRET;

export const razorpayConfigured = Boolean(KEY_ID && KEY_SECRET);
export const razorpayKeyId = KEY_ID ?? "";

/**
 * Creates a Razorpay order for the full amount the dancer pays. With a studio payout account,
 * Razorpay Route transfers the studio's share to that account automatically once the payment is captured;
 * the commission and the convenience fee stay in the platform account (and pay Razorpay's charges).
 */
export async function createOrder(opts: { amountInr: number; studioShareInr: number; receipt: string; payoutAccount: string | null; notes: Record<string, string> }) {
  const amount = opts.amountInr * 100; // paise: workshop price + convenience fee, what the dancer pays
  const studioShare = Math.round(opts.studioShareInr * 100); // price minus commission; you keep the rest
  const body: Record<string, unknown> = { amount, currency: "INR", receipt: opts.receipt, notes: opts.notes };
  if (opts.payoutAccount) {
    body.transfers = [{ account: opts.payoutAccount, amount: studioShare, currency: "INR", notes: opts.notes, on_hold: 0 }];
  }
  const res = await fetch("https://api.razorpay.com/v1/orders", {
    method: "POST",
    headers: { "content-type": "application/json", authorization: "Basic " + Buffer.from(`${KEY_ID}:${KEY_SECRET}`).toString("base64") },
    body: JSON.stringify(body),
  });
  if (!res.ok) throw new Error(`Razorpay order failed: ${res.status} ${await res.text()}`);
  return (await res.json()) as { id: string; amount: number; currency: string };
}

function safeEqual(a: string, b: string) {
  const x = Buffer.from(a), y = Buffer.from(b);
  return x.length === y.length && timingSafeEqual(x, y);
}

/** Checks the signature Razorpay Checkout returns after a successful payment. */
export function verifyPaymentSignature(orderId: string, paymentId: string, signature: string) {
  if (!KEY_SECRET) return false;
  const expected = createHmac("sha256", KEY_SECRET).update(`${orderId}|${paymentId}`).digest("hex");
  return safeEqual(expected, signature);
}

/** Checks the X-Razorpay-Signature header on a webhook call. */
export function verifyWebhookSignature(rawBody: string, signature: string) {
  const secret = process.env.RAZORPAY_WEBHOOK_SECRET;
  if (!secret) return false;
  const expected = createHmac("sha256", secret).update(rawBody).digest("hex");
  return safeEqual(expected, signature);
}
