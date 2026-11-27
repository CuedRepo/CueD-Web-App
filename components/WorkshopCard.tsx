"use client";

import { useEffect, useState } from "react";
import type { Workshop } from "@/lib/types";
import { dayParts, fmtHours, fmtINR, fmtRange } from "@/lib/format";
import { instagramEmbedUrl } from "@/lib/instagram";
import { gradient } from "@/lib/styles";
import { HeartIcon, NoteIcon, PinIcon, PlayIcon, StopIcon } from "./Icons";
import { BookingSheet } from "./BookingSheet";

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
      <div className="fillrow">
        <span>{filled}/{capacity} spots gone</span>
        <span className={tone}>{left === 0 ? "Sold out" : left <= 5 ? `only ${left} left 👀` : `${pct}% full`}</span>
      </div>
      <div className="bar" role="progressbar" aria-valuemin={0} aria-valuemax={capacity} aria-valuenow={filled} aria-label="Spots filled">
        <i className={tone} style={{ width: `${pct}%` }} />
      </div>
    </div>
  );
}

export function WorkshopCard({ w, children }: { w: Workshop; children?: React.ReactNode }) {
  const embed = instagramEmbedUrl(w.video_url);
  const [showVideo, setShowVideo] = useState(false);
  const [booking, setBooking] = useState(false);
  const [liked, setLiked] = useState(false);
  const [count, setCount] = useState(w.interested);
  useEffect(() => setLiked(readLiked().includes(w.id)), [w.id]);
  const d = dayParts(w.starts_at);
  const full = w.capacity != null && w.seats_filled >= w.capacity;

  async function toggleInterest() {
    const next = !liked;
    setLiked(next);
    setCount((c) => c + (next ? 1 : -1));
    try {
      const ids = readLiked().filter((x) => x !== w.id);
      localStorage.setItem(KEY, JSON.stringify(next ? [...ids, w.id] : ids));
    } catch {}
    if (w.is_sample) return; // sample listings only count on this device
    const res = await fetch(`/api/v1/workshops/${w.id}/interest`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ client_id: clientId() }) }).catch(() => null);
    if (!res?.ok) { setLiked(!next); setCount((c) => c + (next ? -1 : 1)); }
  }

  return (
    <article className="card">
      {showVideo ? (
        embed ? (
          <div className="video">
            <iframe src={embed} title={`${w.choreographer_name} choreography on Instagram`} loading="lazy" allow="encrypted-media; picture-in-picture" allowFullScreen />
          </div>
        ) : (
          // Placeholder until the studio adds the artist's Instagram reel.
          <div className="video"><video src="/choreo-sample.mp4" autoPlay muted loop playsInline controls aria-label="Sample choreography video" /></div>
        )
      ) : (
        <div className="poster" style={{ background: gradient(w.style) }}>
          <div className="ptop">
            <span className="stylelbl">{w.style}</span>
            <span className="tags">
              {w.trending && <span className="tag hot">Trending</span>}
              {w.is_sample && <span className="tag">Sample</span>}
            </span>
          </div>
          <div className="date">
            <b>{d.date}</b>
            <span>{d.weekday} · {d.month}<br />{fmtRange(w.starts_at, w.duration_minutes)}</span>
          </div>
        </div>
      )}
      <div className="cbody">
        <div>
          <p className="artist">{w.choreographer_name}</p>
          <p className="ttl">{w.title}</p>
        </div>
        <div className="where">
          <span><PinIcon /> {w.studio.name}{w.studio.area ? `, ${w.studio.area}` : ""}</span>
          <span>{w.level}</span>
          <span>{fmtHours(w.duration_minutes)}</span>
        </div>
        {w.song && <div className="song"><NoteIcon /><span>{w.song}</span></div>}
        <FillBar filled={w.seats_filled} capacity={w.capacity} />
        <div className="cfoot">
          <span className="price">{fmtINR(w.price_inr)}</span>
          {children ?? (
            <>
              <button type="button" className="ibtn" aria-pressed={liked} aria-label="Interested" title="Lowkey interested" onClick={toggleInterest}><HeartIcon />{count}</button>
              <button type="button" className="ibtn" aria-pressed={showVideo} aria-label={showVideo ? "Stop and close video" : "Watch the choreo"} title={showVideo ? "Stop" : "Watch the choreo"} onClick={() => setShowVideo((v) => !v)}>{showVideo ? <StopIcon /> : <PlayIcon />}</button>
              {full ? (
                <span className="book" aria-disabled="true">Sold out</span>
              ) : (
                <button type="button" className="book" onClick={() => setBooking(true)}>Book it</button>
              )}
            </>
          )}
        </div>
      </div>
      {booking && <BookingSheet w={w} onClose={() => setBooking(false)} />}
    </article>
  );
}
