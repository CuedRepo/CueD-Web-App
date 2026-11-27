/**
 * Convenience fee the dancer pays on top of the workshop price, to cover payment-gateway charges
 * (about 2% + 18% GST on Razorpay/Cashfree). Set with NEXT_PUBLIC_CONVENIENCE_FEE_PERCENT; default 2.5.
 * Rounded up to the next rupee. Free workshops have no fee. Shared by the server and the booking sheet.
 */
const raw = Number(process.env.NEXT_PUBLIC_CONVENIENCE_FEE_PERCENT ?? "2.5");
export const CONVENIENCE_FEE_PERCENT = Number.isFinite(raw) && raw >= 0 ? raw : 2.5;

export function convenienceFee(priceInr: number | null | undefined): number {
  if (!priceInr || priceInr <= 0) return 0;
  return Math.ceil((priceInr * CONVENIENCE_FEE_PERCENT) / 100);
}
