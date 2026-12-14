// Collabs: a workshop taught by two choreographers (migration 0040). How their names are shown together.

type Named = { choreographer_name: string; collab_name?: string | null };

/** "Artist A × Artist B" for a collab, otherwise just the artist. */
export const artistNames = (w: Named) => (w.collab_name ? `${w.choreographer_name} × ${w.collab_name}` : w.choreographer_name);

/** Both artists' names (the main artist first), for search and the artist filter. */
export const allArtists = (w: Named) => (w.collab_name ? [w.choreographer_name, w.collab_name] : [w.choreographer_name]);
