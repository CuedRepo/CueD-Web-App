import "server-only";
import { parseSearch, type YouTubeHit } from "./youtube";

/**
 * YouTube Data API search (needs YOUTUBE_API_KEY in Vercel). Each search costs 100 of the free 10,000 daily units, so
 * about 100 searches a day. Only videos that can be embedded, searched from India.
 */
export async function searchYouTube(q: string): Promise<{ hits: YouTubeHit[] } | { error: string }> {
  const key = process.env.YOUTUBE_API_KEY;
  if (!key) return { error: "YOUTUBE_API_KEY isn't set in Vercel yet." };
  const u = new URL("https://www.googleapis.com/youtube/v3/search");
  for (const [k, v] of Object.entries({ part: "snippet", type: "video", videoEmbeddable: "true", maxResults: "8", regionCode: "IN", safeSearch: "moderate", q })) u.searchParams.set(k, v);
  u.searchParams.set("key", key);
  try {
    const res = await fetch(u, { signal: AbortSignal.timeout(8_000), cache: "no-store" });
    const json = await res.json().catch(() => null);
    if (!res.ok) {
      const reason = (json as { error?: { errors?: { reason?: string }[]; message?: string } } | null)?.error;
      if (reason?.errors?.some((e) => e.reason === "quotaExceeded")) return { error: "Today's YouTube search limit is used up. Try again tomorrow." };
      return { error: `YouTube said: ${reason?.message ?? res.status}` };
    }
    return { hits: parseSearch(json, 4) };
  } catch {
    return { error: "Couldn't reach YouTube. Try again." };
  }
}
