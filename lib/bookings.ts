import "server-only";
import { trackBookingConfirmed } from "./track-server";
import { getAdminSupabase } from "./admin";
import { createOrder, razorpayConfigured, razorpayKeyId, verifyPaymentSignature } from "./razorpay";
import { cashfreeConfigured, cashfreeMode, cashfreeOrderPaid, createCashfreeOrder } from "./cashfree";

/** Which gateway takes payments: PAYMENT_PROVIDER=cashfree or razorpay (default). */
export const provider = process.env.PAYMENT_PROVIDER === "cashfree" ? "cashfree" : "razorpay";
const providerReady = provider === "cashfree" ? cashfreeConfigured : razorpayConfigured;
/** Test bookings (no money taken) are allowed in development, or anywhere ALLOW_TEST_BOOKINGS=true. */
export const testBookingsAllowed = process.env.ALLOW_TEST_BOOKINGS === "true" || process.env.NODE_ENV !== "production";
const FEE_PERCENT = Number(process.env.PLATFORM_FEE_PERCENT ?? 0);
/** What the studio receives for one booking: the workshop price minus the platform commission. The convenience fee never goes to the studio. */
export const studioShare = (priceInr: number) => Math.round(priceInr * (1 - FEE_PERCENT / 100) * 100) / 100;
import { notifyDancerOfBooking, notifyStudioOfBooking } from "./notify";
import { CONVENIENCE_FEE_PERCENT } from "./fees";
import { priceOrder } from "./pricing";
import { priceNow } from "./price-tiers";
import { couponMessage, findCoupon } from "./coupons";
import { policyText } from "./policy";
import { sameDancer } from "./same-dancer";
import { bookingState } from "./booking-status";

export type StartResult =
  | { ok: false; status: number; code: string; message: string }
  | {
      ok: true;
      mode: "preview" | "free" | "test" | "razorpay" | "cashfree";
      bookingId?: string;
      amount_inr?: number;
      list_price_inr?: number;
      coupon_discount_inr?: number;
      fee_inr?: number;
      total_inr?: number;
      cashfree?: { order_id: string; payment_session_id: string; environment: "sandbox" | "production" };
      razorpay?: { key_id: string; order_id: string; amount: number; currency: string; name: string; description: string; prefill: Record<string, string> };
    };

const bad = (status: number, code: string, message: string) => ({ ok: false as const, status, code, message });

const ALREADY_BOOKED = "You've already booked this workshop with this email or phone. Your ticket is in your email.";

/**
 * True when this workshop already has a confirmed booking for the same email or phone (one seat per dancer).
 * `exceptId` skips the booking being confirmed. Compared in code: a workshop has at most a few hundred bookings.
 */
export async function alreadyBooked(db: NonNullable<ReturnType<typeof getAdminSupabase>>, workshopId: string, email: string, phone: string, exceptId?: string) {
  const { data } = await db.from("bookings").select("id, email, phone").eq("workshop_id", workshopId).in("status", ["paid", "test"]);
  return (data ?? []).some((b) => b.id !== exceptId && sameDancer({ email, phone }, { email: b.email as string, phone: b.phone as string }));
}

/**
 * Holds a pending booking. `acceptPolicy` says the dancer ticked "I agree" to the studio's refund policy;
 * the API route decides whether a missing tick is allowed (old app builds). The policy text is stored on the booking.
 */
export async function startBooking(input: { workshopId?: string; name?: string; phone?: string; email?: string; age?: unknown; userId?: string | null; source?: "web" | "android" | "ios"; acceptPolicy?: boolean; couponCode?: string | null }): Promise<StartResult> {
  const name = input.name?.trim() ?? "";
  const age = Number(input.age);
  const phone = (input.phone ?? "").replace(/[^\d+]/g, "");
  const email = input.email?.trim().toLowerCase() ?? "";
  if (!input.workshopId || !name || phone.length < 10 || !/^[^@\s]+@[^@\s]+\.[a-z]{2,}$/.test(email)) {
    return bad(400, "invalid_details", "Please enter your name, a 10-digit phone number and a valid email.");
  }
  if (!/^\p{L}[\p{L}\p{M} .'-]{0,79}$/u.test(name)) return bad(400, "invalid_name", "Please enter your name using letters only.");
  if (!Number.isInteger(age) || age < 5 || age > 100) return bad(400, "invalid_age", "Please enter your age (5–100).");
  const db = getAdminSupabase();
  if (!db) return { ok: true, mode: "preview" };

  const { data } = await db
    .from("workshops")
    .select("id, title, choreographer_name, price_inr, capacity, seats_filled, status, starts_at, duration_minutes, studio:studios(id, name, payout_account_id, refund_policy_preset, refund_policy)")
    .eq("id", input.workshopId)
    .maybeSingle();
  const w = data as unknown as {
    id: string; title: string; choreographer_name: string; price_inr: number | null; capacity: number | null;
    seats_filled: number; status: string; starts_at: string; duration_minutes: number | null; studio: { id: string; name: string; payout_account_id: string | null; refund_policy_preset: string | null; refund_policy: string | null };
  } | null;
  // Bookable until the class ends (also while it's on); same codes as before for the apps.
  const state = w ? bookingState(w) : null;
  if (!w || w.status !== "approved" || state === "over" || state === "removed") return bad(404, "not_bookable", "This workshop isn't open for booking.");
  if (state === "full") return bad(409, "full", "Sorry, this workshop is full.");
  // Copied from an unclaimed studio's own site (migration 0030): it takes its own bookings, never cueD. Checked on
  // its own so this still works before that migration (the column is missing then and the read just fails).
  const { data: ext } = await db.from("workshops").select("external_source").eq("id", w.id).maybeSingle();
  if ((ext as { external_source?: string | null } | null)?.external_source) {
    return bad(409, "book_on_studio_site", "This studio takes bookings on its own website. Use “Book on studio site”.");
  }
  if (await alreadyBooked(db, w.id, email, phone)) return bad(409, "already_booked", ALREADY_BOOKED);

  // Early bird / phase pricing (migration 0044): the first tier that still holds, else the regular price. Read on
  // its own so booking still works before that migration (the column is missing then and the read just fails).
  const { data: tiers } = await db.from("workshops").select("price_tiers").eq("id", w.id).maybeSingle();
  const listPrice = priceNow({ ...w, price_tiers: (tiers as { price_tiers?: unknown } | null)?.price_tiers }).price ?? 0;
  // One optional coupon from this workshop's studio, priced with the shared rules in lib/pricing.ts.
  let coupon = null;
  if (input.couponCode && String(input.couponCode).trim()) {
    const found = await findCoupon(db, input.couponCode, [w.studio.id], email);
    if (!found.ok) return bad(400, found.code, couponMessage(found.code));
    coupon = found.coupon;
  }
  const priced = priceOrder({ items: [{ workshopId: w.id, studioId: w.studio.id, priceInr: listPrice }], coupon, feePercent: CONVENIENCE_FEE_PERCENT });
  if (priced.couponError) return bad(400, priced.couponError.code, couponMessage(priced.couponError.code, priced.couponError.shortByInr));
  const line = priced.lines[0];
  const amount = line.amountInr; // the studio's side, after any discount
  const fee = line.feeInr; // paid by the dancer on top of the price, worked out on the discounted price
  const total = priced.totalInr;
  // On the live site, a paid workshop whose studio can't take payments yet is not bookable
  // (otherwise a dancer would get a seat without paying). Set ALLOW_TEST_BOOKINGS=true on a preview/test site.
  const canPay = providerReady && Boolean(w.studio.payout_account_id);
  if (amount > 0 && !canPay && !testBookingsAllowed) return bad(409, "booking_not_open", "Online booking for this studio opens soon. Tap Interested to hear first.");
  const { data: booking, error } = await db
    .from("bookings")
    .insert({ workshop_id: w.id, studio_id: w.studio.id, user_id: input.userId ?? null, source: input.source ?? "web", name, phone, email, age, amount_inr: amount, fee_inr: fee,
      list_price_inr: listPrice, coupon_id: coupon && line.couponDiscountInr > 0 ? coupon.id : null, coupon_discount_inr: line.couponDiscountInr,
      policy_text: policyText(w.studio), policy_accepted_at: input.acceptPolicy ? new Date().toISOString() : null,
      provider: amount > 0 && providerReady && w.studio.payout_account_id ? provider : null })
    .select("id")
    .single();
  if (error || !booking) return bad(500, "booking_failed", "Couldn't start the booking. Please try again.");

  const money = { amount_inr: amount, list_price_inr: listPrice, coupon_discount_inr: line.couponDiscountInr, fee_inr: fee, total_inr: total };
  if (amount === 0) return { ok: true, mode: "free", bookingId: booking.id, ...money, fee_inr: 0, total_inr: 0 };
  if (!providerReady || !w.studio.payout_account_id) return { ok: true, mode: "test", bookingId: booking.id, ...money };

  if (provider === "cashfree") {
    const order = await createCashfreeOrder({
      orderId: `bk-${booking.id}`,
      amountInr: total,
      vendorId: w.studio.payout_account_id,
      studioShareInr: studioShare(amount),
      customer: { id: booking.id, name, email, phone },
      note: `${w.choreographer_name} · ${w.studio.name}`,
    });
    await db.from("bookings").update({ provider_order_id: order.order_id }).eq("id", booking.id);
    return { ok: true, mode: "cashfree", bookingId: booking.id, ...money, cashfree: { order_id: order.order_id, payment_session_id: order.payment_session_id, environment: cashfreeMode } };
  }

  const order = await createOrder({
    amountInr: total,
    studioShareInr: studioShare(amount),
    receipt: booking.id,
    payoutAccount: w.studio.payout_account_id,
    notes: { booking_id: booking.id, workshop: w.title, studio: w.studio.name },
  });
  await db.from("bookings").update({ provider_order_id: order.id }).eq("id", booking.id);
  return {
    ok: true,
    mode: "razorpay",
    bookingId: booking.id,
    ...money,
    razorpay: {
      key_id: razorpayKeyId,
      order_id: order.id,
      amount: order.amount,
      currency: order.currency,
      name: "cueD",
      description: `${w.choreographer_name} · ${w.studio.name}`,
      prefill: { name, email, contact: phone },
    },
  };
}

/** Confirms a booking: checks the Razorpay signature, or allows free/test bookings. Takes a seat and emails the studio. */
export async function confirmBooking(
  bookingId: string,
  payment: { razorpay_order_id?: string; razorpay_payment_id?: string; razorpay_signature?: string },
): Promise<{ ok: true; status: "paid" | "test"; ticketCode: string | null } | { ok: false; status: number; code: string; message: string }> {
  const db = getAdminSupabase();
  if (!db) return bad(503, "not_configured", "The database isn't connected yet.");
  const { data: b } = await db
    .from("bookings")
    .select("id, status, amount_inr, provider, provider_order_id, ticket_code, workshop_id, email, phone, studio:studios(payout_account_id)")
    .eq("id", bookingId)
    .maybeSingle();
  if (!b) return bad(404, "not_found", "Booking not found.");
  if (b.status === "paid" || b.status === "test") return { ok: true, status: b.status, ticketCode: b.ticket_code ?? null };

  let status: "paid" | "test";
  let paymentId: string | null = null;
  if (b.provider_order_id && b.provider === "cashfree") {
    // Never trust the client: ask Cashfree directly.
    const r = await cashfreeOrderPaid(b.provider_order_id);
    if (!r.paid) return bad(400, "payment_unverified", "Payment isn't complete yet.");
    status = "paid";
    paymentId = r.paymentId;
  } else if (b.provider_order_id) {
    const valid =
      payment.razorpay_order_id === b.provider_order_id && !!payment.razorpay_payment_id && !!payment.razorpay_signature &&
      verifyPaymentSignature(b.provider_order_id, payment.razorpay_payment_id, payment.razorpay_signature);
    if (!valid) return bad(400, "payment_unverified", "Payment couldn't be verified.");
    status = "paid";
    paymentId = payment.razorpay_payment_id!;
  } else {
    const studio = b.studio as unknown as { payout_account_id: string | null } | null;
    if (b.amount_inr > 0 && providerReady && studio?.payout_account_id) return bad(402, "payment_required", "Payment required.");
    // No money has moved, so a second seat for the same dancer (two bookings started at once) can still be refused.
    if (await alreadyBooked(db, b.workshop_id, b.email, b.phone, b.id)) return bad(409, "already_booked", ALREADY_BOOKED);
    status = b.amount_inr === 0 ? "paid" : "test";
  }
  const { data: settled, error } = await db.rpc("settle_booking", { p_booking: b.id, p_status: status, p_payment: paymentId });
  if (error) return bad(500, "confirm_failed", "Couldn't confirm the booking.");
  // Only the call that actually settled the booking sends emails, so a retry or a webhook never sends twice.
  if (settled) await Promise.all([notifyStudioOfBooking(b.id), notifyDancerOfBooking(b.id), trackBookingConfirmed(b.id, "confirm")]);
  return { ok: true, status, ticketCode: b.ticket_code ?? null };
}
