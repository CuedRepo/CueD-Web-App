// Finding a workshop's choreo on YouTube (Admin → Videos). The admin always picks the match: the same artist and song
// often has several videos, and the workshop's own choreo is often not on YouTube at all.
// Pure helpers here (unit-tested in youtube.test.ts); the API call is in lib/youtube-server.ts.

export type YouTubeHit = { id: string; title: string; channel: string; thumb: string; published: string };

/** What to search for: artist and song, plus "dance" so film songs bring up choreography, not the music video. */
export function youtubeQuery(w: { choreographer_name: string; song?: string | null; collab_name?: string | null }): string {
  return [w.choreographer_name, w.collab_name, w.song, "dance choreography"].filter((x) => x && String(x).trim()).join(" ");
}

const ENTITIES: Record<string, string> = { "&amp;": "&", "&quot;": '"', "&#39;": "'", "&lt;": "<", "&gt;": ">" };
const decode = (s: string) => s.replace(/&(amp|quot|#39|lt|gt);/g, (m) => ENTITIES[m] ?? m);

type Snippet = { title?: string; channelTitle?: string; publishedAt?: string; thumbnails?: Record<string, { url?: string }> };

/** The search.list answer → up to `max` videos. Anything that isn't a well-formed video result is skipped. */
export function parseSearch(json: unknown, max = 4): YouTubeHit[] {
  const items = (json as { items?: { id?: { videoId?: string }; snippet?: Snippet }[] } | null)?.items ?? [];
  const out: YouTubeHit[] = [];
  for (const it of items) {
    const id = it.id?.videoId;
    if (!id || !/^[A-Za-z0-9_-]{11}$/.test(id)) continue;
    const s = it.snippet ?? {};
    out.push({
      id,
      title: decode(s.title ?? ""),
      channel: decode(s.channelTitle ?? ""),
      thumb: `https://i.ytimg.com/vi/${id}/mqdefault.jpg`,
      published: (s.publishedAt ?? "").slice(0, 10),
    });
    if (out.length >= max) break;
  }
  return out;
}

export const youtubeWatchUrl = (id: string) => `https://www.youtube.com/watch?v=${id}`;
