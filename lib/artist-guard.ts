// Who may use the artist area (/artist/*) — the pure rule, so it can be unit-tested. lib/artist-auth.ts applies it.

export type ArtistGuardInput = {
  signedIn: boolean;
  role: "user" | "studio" | "admin" | null;
  /** The person's artist record, if they have one. */
  artistStatus: "listed" | "approved" | "suspended" | null;
};

/**
 * Where to send someone who opens an artist page, or null when they may stay:
 * not signed in → sign in on the Artist tab; studio or admin logins → their own areas; anyone who isn't an approved
 * artist (no record, pending, rejected or suspended) → the application page, which explains where they stand.
 */
export function artistRedirect(v: ArtistGuardInput, here = "/artist"): string | null {
  if (!v.signedIn) return `/login?as=artist&next=${encodeURIComponent(here)}`;
  if (v.role === "studio") return "/dashboard";
  if (v.role === "admin") return "/admin";
  return v.artistStatus === "approved" ? null : "/artist/apply";
}

/** The artist area's tabs. */
export const ARTIST_TABS: [string, string][] = [
  ["/artist", "Overview"],
  ["/artist/requests", "Requests"],
  ["/artist/venues", "Venues"],
  ["/artist/profile", "Profile"],
];
