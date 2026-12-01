"use client";

import { useEffect, useRef, useState } from "react";

type Photo = { id: string; url: string };

/**
 * Gallery on a studio's page: square thumbnails; tapping one opens a full-screen viewer (the poster lightbox's
 * dialog) with previous/next, swipe, arrow keys, Esc or tap outside to close, and "3 / 8". Focus goes back to
 * the thumbnail on close.
 */
export function StudioGallery({ photos, studio }: { photos: Photo[]; studio: string }) {
  const [at, setAt] = useState<number | null>(null);
  const thumbs = useRef<(HTMLButtonElement | null)[]>([]);
  if (photos.length === 0) return null;
  return (
    <>
      <ul className="galgrid">
        {photos.map((p, i) => (
          <li key={p.id}>
            <button type="button" ref={(el) => { thumbs.current[i] = el; }} onClick={() => setAt(i)} aria-label={`Open photo ${i + 1} of ${photos.length}`}>
              {/* eslint-disable-next-line @next/next/no-img-element -- a studio upload from our own bucket */}
              <img src={p.url} alt="" loading="lazy" decoding="async" />
            </button>
          </li>
        ))}
      </ul>
      {at !== null && (
        <Viewer photos={photos} start={at} studio={studio} onClose={(last) => { setAt(null); thumbs.current[last]?.focus(); }} />
      )}
    </>
  );
}

function Viewer({ photos, start, studio, onClose }: { photos: Photo[]; start: number; studio: string; onClose: (last: number) => void }) {
  const ref = useRef<HTMLDialogElement>(null);
  const [i, setI] = useState(start);
  const touch = useRef<{ x: number; y: number } | null>(null);
  const n = photos.length;
  const go = (d: number) => setI((x) => (x + d + n) % n);
  const last = useRef(start);
  last.current = i;

  useEffect(() => { ref.current?.showModal(); }, []);
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "ArrowRight") { e.preventDefault(); go(1); }
      if (e.key === "ArrowLeft") { e.preventDefault(); go(-1); }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- go only uses n, which doesn't change while open
  }, [n]);

  return (
    <dialog
      ref={ref}
      className="lightbox gallerybox"
      aria-label={`${studio} photos`}
      onClose={() => onClose(last.current)}
      onClick={(e) => { if (e.target === e.currentTarget) ref.current?.close(); }}
      onTouchStart={(e) => { const t = e.touches[0]; touch.current = { x: t.clientX, y: t.clientY }; }}
      onTouchEnd={(e) => {
        const s = touch.current, t = e.changedTouches[0];
        touch.current = null;
        if (!s) return;
        const dx = t.clientX - s.x, dy = t.clientY - s.y;
        if (Math.abs(dx) > 40 && Math.abs(dx) > Math.abs(dy)) go(dx < 0 ? 1 : -1);
      }}
    >
      {/* eslint-disable-next-line @next/next/no-img-element -- a studio upload from our own bucket */}
      <img src={photos[i].url} alt={`${studio}: photo ${i + 1} of ${n}`} />
      <span className="galpos" aria-live="polite">{i + 1} / {n}</span>
      {n > 1 && (
        <>
          <button type="button" className="galnav prev" onClick={() => go(-1)} aria-label="Previous photo">‹</button>
          <button type="button" className="galnav next" onClick={() => go(1)} aria-label="Next photo">›</button>
        </>
      )}
      <button type="button" className="lightbox-x" onClick={() => ref.current?.close()} aria-label="Close photos">×</button>
    </dialog>
  );
}
