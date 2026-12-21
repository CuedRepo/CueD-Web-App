"use client";

import { useState, useTransition } from "react";
import type { YouTubeHit } from "@/lib/youtube";
import { findYouTubeVideos, pickYouTubeVideo } from "@/app/admin/video-actions";

/** One workshop row in Admin → Videos: search YouTube, preview the matches, and pick one (or none). */
export function YouTubeFinder({ workshopId }: { workshopId: string }) {
  const [hits, setHits] = useState<YouTubeHit[] | null>(null);
  const [q, setQ] = useState("");
  const [msg, setMsg] = useState<string | null>(null);
  const [saved, setSaved] = useState<string | null>(null);
  const [pending, start] = useTransition();

  const search = (words?: string) => start(async () => {
    setMsg(null);
    const r = await findYouTubeVideos(workshopId, words);
    if ("error" in r) { setMsg(r.error); return; }
    setHits(r.hits); setQ(r.q);
    if (r.hits.length === 0) setMsg("No embeddable videos found. Try other words.");
  });
  const pick = (id: string) => start(async () => {
    const r = await pickYouTubeVideo(workshopId, id);
    if ("error" in r) setMsg(r.error); else setSaved(id);
  });

  if (saved) return <p className="ok" role="status">Saved. It plays on the card now.</p>;
  return (
    <div className="ytfind">
      {hits === null ? (
        <button type="button" className="btn ghost" onClick={() => search()} disabled={pending}>{pending ? "Searching…" : "Find on YouTube"}</button>
      ) : (
        <form className="row" onSubmit={(e) => { e.preventDefault(); search(q); }}>
          <input aria-label="Search words" value={q} onChange={(e) => setQ(e.target.value)} style={{ minWidth: 260 }} />
          <button className="btn ghost" disabled={pending}>{pending ? "Searching…" : "Search again"}</button>
        </form>
      )}
      {msg && <p className="err" role="alert">{msg}</p>}
      {hits && hits.length > 0 && (
        <ul className="ythits">
          {hits.map((h) => (
            <li key={h.id}>
              <a href={`https://www.youtube.com/watch?v=${h.id}`} target="_blank" rel="noopener noreferrer" title="Watch on YouTube first">
                {/* eslint-disable-next-line @next/next/no-img-element -- YouTube's own thumbnail */}
                <img src={h.thumb} alt="" width={160} height={90} loading="lazy" />
              </a>
              <span><b>{h.title}</b><small>{h.channel}{h.published ? ` · ${h.published}` : ""}</small></span>
              <button type="button" className="btn" onClick={() => pick(h.id)} disabled={pending}>Use this</button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
