// Product analytics events (PostHog). Client-side; safe to call anywhere in the browser, does nothing when PostHog
// isn't set up (no NEXT_PUBLIC_POSTHOG_KEY) or hasn't loaded. PostHog is started in instrumentation-client.ts.
// Events (all carry the workshop's properties below):
//   workshop_card_viewed  a card was at least half on screen (once per card per page)
//   reel_played           Watch tapped on a card
//   workshop_shared       Share tapped on a card (method: the phone's share menu, or our window with the link)
//   studio_site_clicked   "Book on studio site ↗" tapped (an imported listing): the "we sent you X dancers" number
//   booking_started       the booking sheet opened
//   booking_completed     the booking sheet reached "done" (the server also sends booking_confirmed, lib/track-server.ts)
import posthog from "posthog-js";
import type { Workshop } from "./types";

export type TrackEvent = "workshop_card_viewed" | "reel_played" | "workshop_shared" | "studio_site_clicked" | "booking_started" | "booking_completed";

/** What every workshop event says about the workshop. No personal data. */
export function workshopProps(w: Workshop): Record<string, string | number | boolean | null> {
  return {
    workshop_id: w.id,
    studio_slug: w.studio.slug,
    studio_name: w.studio.name,
    artist: w.choreographer_name,
    song: w.song ?? null,
    starts_at: w.starts_at,
    price_inr: w.price_inr,
    imported: Boolean(w.external_source),
    external_source: w.external_source ?? null,
    is_sample: w.is_sample,
  };
}

export function track(event: TrackEvent, w: Workshop, extra: Record<string, string | number | boolean | null> = {}): void {
  try {
    if (!posthog.__loaded) return;
    posthog.capture(event, { ...workshopProps(w), ...extra });
  } catch {
    // Analytics must never break the page.
  }
}
