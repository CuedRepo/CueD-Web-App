// The order of workshop cards in each week's row on the home page and in a studio's row (components/WorkshopBrowser).

type Orderable = { starts_at: string; video_url?: string | null; booking_state?: string };

/**
 * Workshops with a video (a clip of the choreography) first, then the rest, each group soonest first. Classes that
 * are already over go last, video or not, so a finished class is never the first card. The sort is stable.
 */
export function videoFirst<T extends Orderable>(list: T[]): T[] {
  const rank = (w: T) => (w.booking_state === "over" || w.booking_state === "removed" ? 2 : w.video_url ? 0 : 1);
  return [...list].sort((a, b) => rank(a) - rank(b) || a.starts_at.localeCompare(b.starts_at));
}
