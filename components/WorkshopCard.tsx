"use client";

import { useEffect, useState } from "react";
import type { Workshop } from "@/lib/types";
import { fmtINR, fmtRange } from "@/lib/format";
import { instagramEmbedUrl } from "@/lib/instagram";

const KEY = "wknd-interested";
function readLiked(): string[] {
  try { return JSON.parse(localStorage.getItem(KEY) ?? "[]"); } catch { return []; }
}
function clientId() {
  try {
    let id = localStorage.getItem("wknd-client");
    if (!id) { id = crypto.randomUUID(); localStorage.setItem("wknd-client", id); }
    return id;
  } catch { return crypto.randomUUID(); }
}

export function FillBar({ filled, capacity }: { filled: number; capacity: number | null }) {
  if (!capacity) return null;
  const pct = Math.min(100, Math.round((filled / capacity) * 100));
  const left = Math.max(0, capacity - filled);
  const tone = pct >= 90 ? "hot" : pct >= 70 ? "warm" : "";
  return (
    <div className="fill">
      <div className="fill-row">
        <span>{filled} of {capacity} spots filled</span>
        <span className={tone}>{left === 0 ? "Full" : left <= 5 ? `Only ${left} left` : `${pct}% full`}</span>
      </div>
      <div className="bar" role="progressbar" aria-valuemin={0} aria-valuemax={capacity} aria-valuenow={filled} aria-label="Spots filled">
        <i className={tone} style={{ width: `${pct}%` }} />
      </div>
    </div>
  );
}

export function WorkshopCard({ w, children }: { w: Workshop; children?: React.ReactNode }) {
  const hours = w.duration_minutes / 60;
  const embed = instagramEmbedUrl(w.video_url);
  const [showVideo, setShowVideo] = useState(false);
  const [liked, setLiked] = useState(false);
  const [count, setCount] = useState(w.interested);
  useEffect(() => setLiked(readLiked().includes(w.id)), [w.id]);

  async function toggleInterest() {
    const next = !liked;
    setLiked(next);
    setCount((c) => c + (next ? 1 : -1));
    try {
      const ids = readLiked().filter((x) => x !== w.id);
      localStorage.setItem(KEY, JSON.stringify(next ? [...ids, w.id] : ids));
    } catch {}
    if (w.is_sample) return; // sample listings only count on this device
    const res = await fetch("/api/interest", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ id: w.id, client: clientId() }) }).catch(() => null);
    if (!res?.ok) { setLiked(!next); setCount((c) => c + (next ? -1 : 1)); }
  }

  return (
    <article className="card">
      <div className="crow">
        <span className="time">{fmtRange(w.starts_at, w.duration_minutes)}</span>
        <span className="badges">
          {w.trending && <span className="badge trend">Trending</span>}
          <span className={`badge ${w.is_sample ? "sample" : "real"}`}>{w.is_sample ? "Sample" : "Verified"}</span>
        </span>
      </div>
      <h3>{w.title}</h3>
      <div className="who">
        with <strong>{w.choreographer_name}</strong> · {w.studio.name}
        {w.studio.area ? `, ${w.studio.area}` : ""}
      </div>
      {w.song && <div className="song"><span aria-hidden="true">♪</span> {w.song}</div>}
      <div className="meta">
        <span className="style">{w.style}</span>
        <span>{w.level}</span>
        <span>{hours} hr{hours > 1 ? "s" : ""}</span>
      </div>
      <FillBar filled={w.seats_filled} capacity={w.capacity} />

      <div className="actions">
        <button type="button" className="chip" aria-pressed={liked} onClick={toggleInterest}>
          {liked ? "★ Interested" : "☆ Interested"} · {count}
        </button>
        <button type="button" className="chip" aria-expanded={showVideo} onClick={() => setShowVideo((v) => !v)}>
          {showVideo ? "Hide choreo" : "▶ Watch choreo"}
        </button>
      </div>
      {showVideo &&
        (embed ? (
          <div className="video">
            <iframe src={embed} title={`${w.choreographer_name} choreography on Instagram`} loading="lazy" allow="encrypted-media; picture-in-picture" allowFullScreen />
          </div>
        ) : (
          <div className="video empty-video">The studio hasn&apos;t added a choreography video for this workshop yet.</div>
        ))}

      <div className="cfoot">
        <span className="price">{fmtINR(w.price_inr)}</span>
        {children ??
          (w.registration_url ? (
            <a className="btn" href={w.registration_url} target="_blank" rel="noopener noreferrer">Register on official page ↗</a>
          ) : (
            <span className="btn" aria-disabled="true" title="No registration link yet">Link coming soon</span>
          ))}
      </div>
    </article>
  );
}
