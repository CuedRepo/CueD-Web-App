import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import { isMediaOfKind, mediaStudio } from "./media";

export type SavedPoster = { url: string; label: string | null };

/**
 * A studio's saved posters, newest first, for "Choose from saved posters" in the workshop form: the copies the
 * imports saved (studio_posters, migration 0039) and every poster in the studio's own folder that its workshops have
 * used (uploads included). Each image once. `db` must be able to read both (the service role).
 */
export async function studioPosters(db: SupabaseClient, studioId: string, limit = 120): Promise<SavedPoster[]> {
  const [saved, used] = await Promise.all([
    db.from("studio_posters").select("url, label, created_at").eq("studio_id", studioId).order("created_at", { ascending: false }).limit(limit),
    db.from("workshops").select("poster_url, choreographer_name, song, starts_at").eq("studio_id", studioId).not("poster_url", "is", null)
      .order("starts_at", { ascending: false }).limit(400),
  ]);
  const out = new Map<string, SavedPoster & { at: string }>();
  const own = (u: string) => mediaStudio(u) === studioId.toLowerCase() && isMediaOfKind(u, "poster");
  // Before 0039 the table is missing: just the workshops' posters.
  for (const r of saved.error ? [] : saved.data ?? []) out.set(r.url as string, { url: r.url as string, label: (r.label as string | null) ?? null, at: r.created_at as string });
  for (const w of used.data ?? []) {
    const u = w.poster_url as string;
    if (!own(u)) continue;
    const label = [w.choreographer_name, w.song].filter(Boolean).join(" · ") || null;
    const have = out.get(u);
    if (!have) out.set(u, { url: u, label, at: w.starts_at as string });
    else if (w.starts_at > have.at) have.at = w.starts_at as string; // last used counts as newest
  }
  return [...out.values()].sort((a, b) => b.at.localeCompare(a.at)).slice(0, limit).map(({ url, label }) => ({ url, label }));
}
