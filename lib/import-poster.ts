// When the daily import may change a listing's poster (lib/import-runner.ts). Plain functions, so they're tested
// without a database (lib/import-poster.test.ts).

/** Posters on the studios' own sites (what the importers read). Listings made before migration 0039 still use them. */
export const IMPORTED_POSTER = /^https:\/\/(static\.wixstatic\.com|danceinn\.studio|rtribednw\.in|cdn\.yoactiv\.com|storage\.googleapis\.com\/cityvibe|yxtirfimfodossyoexen\.supabase\.co\/storage\/v1\/object\/public\/workshop-posters)\//;

export type PosterState = { poster_url: string | null; imported_poster_url?: string | null; poster_focus_for?: string | null };

/**
 * The poster fields to write on an existing listing, given the poster the import wants on it now (`target`: our saved
 * copy, or the studio's own URL when the copy couldn't be saved) and `source`, the studio-site URL it came from.
 *
 * The listing follows the studio's site while nobody has changed its poster: it has none, still shows a studio-site
 * URL (made before 0039), or still shows the poster the import last put there (`imported_poster_url`, only known when
 * `track` is on, i.e. migration 0039 has run). A poster an admin or the studio picked or uploaded is never replaced.
 * When a studio-site URL is swapped for our copy of the same image, the face focus worked out for it is kept.
 */
export function posterChange(have: PosterState, target: string | null, source: string | null, track: boolean): Record<string, string> {
  if (!target) return {};
  const current = have.poster_url ?? null;
  const followsSite = !current || IMPORTED_POSTER.test(current) || (track && !!have.imported_poster_url && current === have.imported_poster_url);
  if (!followsSite) return {};
  const out: Record<string, string> = {};
  if (current !== target) {
    out.poster_url = target;
    if (current && current === source && have.poster_focus_for === current) out.poster_focus_for = target;
  }
  if (track && have.imported_poster_url !== target) out.imported_poster_url = target;
  return out;
}
