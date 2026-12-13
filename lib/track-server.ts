import "server-only";
import { getAdminSupabase } from "./admin";

// Server-side analytics: one booking_confirmed event per booking, sent when the booking is settled (paid, free or a
// test booking), by whichever path settled it: the confirm call from the booking sheet or a payment webhook. This is
// the reliable bookings count (the browser's booking_completed is missed when a dancer closes the page after paying).
// Sent straight to PostHog's capture API; does nothing without NEXT_PUBLIC_POSTHOG_KEY. Never throws.

const HOST = (process.env.NEXT_PUBLIC_POSTHOG_HOST || "https://us.i.posthog.com").replace(/\/+$/, "");

export async function trackBookingConfirmed(bookingId: string, via: "confirm" | "razorpay_webhook" | "cashfree_webhook"): Promise<void> {
  const key = process.env.NEXT_PUBLIC_POSTHOG_KEY;
  const db = getAdminSupabase();
  if (!key || !db) return;
  try {
    const { data: b } = await db
      .from("bookings")
      .select("id, status, amount_inr, provider, created_at, workshop:workshops(id, choreographer_name, song, starts_at, price_inr, is_sample, external_source, studio:studios(slug, name))")
      .eq("id", bookingId)
      .maybeSingle();
    if (!b) return;
    const w = b.workshop as unknown as {
      id: string; choreographer_name: string; song: string | null; starts_at: string; price_inr: number | null;
      is_sample: boolean; external_source: string | null; studio: { slug: string; name: string } | null;
    } | null;
    await fetch(`${HOST}/i/v0/e/`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        api_key: key,
        event: "booking_confirmed",
        // No dancer details: the booking id stands in for the person.
        distinct_id: `booking:${b.id}`,
        properties: {
          $process_person_profile: false,
          booking_id: b.id,
          status: b.status,
          amount_inr: b.amount_inr,
          provider: b.provider ?? null,
          via,
          workshop_id: w?.id ?? null,
          studio_slug: w?.studio?.slug ?? null,
          studio_name: w?.studio?.name ?? null,
          artist: w?.choreographer_name ?? null,
          song: w?.song ?? null,
          starts_at: w?.starts_at ?? null,
          price_inr: w?.price_inr ?? null,
          is_sample: w?.is_sample ?? null,
        },
      }),
      signal: AbortSignal.timeout(4_000),
    });
  } catch {
    // Analytics must never break a booking.
  }
}
