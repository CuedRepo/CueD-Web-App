"use client";

import { useEffect, useRef, useState } from "react";
import type { Workshop } from "@/lib/types";
import { dayParts, fmtINR, fmtRange } from "@/lib/format";
import { instagramProfileUrl } from "@/lib/instagram";
import { artistNames } from "@/lib/collab";
import { clipHasSound, parseVideo, type AudioProbe, type ParsedVideo } from "@/lib/video";
import { gradient, initials } from "@/lib/styles";
import { cardFocus, cardImage } from "@/lib/studio-profile";
import { HeartIcon, NoteIcon, PinIcon, PlayIcon } from "./Icons";
import { BookingSheet } from "./BookingSheet";
import { ShareButton } from "./ShareButton";
import { track } from "@/lib/track";
import { bookingState, fullContact, type BookingState } from "@/lib/booking-status";
import { isLive } from "@/lib/home-rows";
import { priceNow, tierNote, tierUrgent } from "@/lib/price-tiers";
import { artistSlug } from "@/lib/artist-pages";

const KEY = "wknd-interested";
// Set while the page is being left (reload, close, new URL), when in-flight requests get cut off.
let leaving = false;
if (typeof window !== "undefined") {
  window.addEventListener("pagehide", () => { leaving = true; });
  window.addEventListener("pageshow", () => { leaving = false; }); // back/forward cache restore
}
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
        <span>{filled}/{capacity} Filled</span>
        {left <= 5 && <span className={tone}>{left === 0 ? "Full" : `${left} left`}</span>}
      </div>
      <div className="bar" role="progressbar" aria-valuemin={0} aria-valuemax={capacity} aria-valuenow={filled} aria-label="Spots filled">
        <i className={tone} style={{ width: `${pct}%` }} />
      </div>
    </div>
  );
}

// Placeholder clip for sample cards. This file has NO audio track, so those cards show "No sound in this clip".
// To give sample cards sound, replace public/choreo-sample.mp4 with a short clip (under 2 MB) whose music we're
// allowed to use. Nothing else needs to change: the player detects the sound track by itself.
const SAMPLE_VIDEO: ParsedVideo = { kind: "file", src: "/choreo-sample.mp4", vertical: false };

/** An uploaded clip (or the sample). Starts with sound when the browser allows it, else muted with "Tap for sound". */
function FileVideo({ w, src, close }: { w: Workshop; src: string; close: React.ReactNode }) {
  const ref = useRef<HTMLVideoElement>(null);
  const [muted, setMuted] = useState(false);
  // null: not known yet (treated as "has sound"), so the sound button only disappears when we're sure.
  const [sound, setSound] = useState<boolean | null>(null);
  const poster = cardImage(w) ?? undefined;

  useEffect(() => {
    const v = ref.current;
    if (!v) return;
    // The Watch tap counts as a user gesture, so try with sound first; fall back to muted if the browser refuses.
    v.muted = false;
    v.play().catch(() => {
      if (ref.current !== v) return;
      v.muted = true;
      setMuted(true);
      void v.play().catch(() => {});
    });
  }, []);

  function probe(e: React.SyntheticEvent<HTMLVideoElement>) {
    if (sound !== null) return;
    const has = clipHasSound(e.currentTarget as unknown as AudioProbe);
    if (has !== null) setSound(has);
  }

  function unmute() {
    const v = ref.current;
    if (!v) return;
    // iPhone Safari needs muted off, the volume up and play() again, all inside the tap.
    v.muted = false;
    v.volume = 1;
    void v.play().catch(() => {});
  }

  return (
    <div className={sound === false ? "video file nosound" : "video file"}>
      <video ref={ref} src={src} poster={poster} loop playsInline controls preload="metadata" aria-label={`${artistNames(w)} choreography video`}
        onVolumeChange={(e) => setMuted(e.currentTarget.muted)} onLoadedMetadata={probe} onTimeUpdate={probe} />
      {sound === false
        ? <span className="vsound vnote" role="note">No sound in this clip</span>
        : muted && <button type="button" className="vsound" onClick={unmute}>Tap for sound</button>}
      {close}
    </div>
  );
}

/** The workshop's video, playing inside the card: an uploaded clip, YouTube, or Instagram's embed. */
function VideoPlayer({ w, video, onClose }: { w: Workshop; video: ParsedVideo; onClose: () => void }) {
  const close = <button type="button" className="vclose" onClick={onClose} aria-label="Close video" title="Close">×</button>;
  if (video.kind === "file") return <FileVideo w={w} src={video.src} close={close} />;
  // YouTube: autoplay=1 without mute=1 (lib/video.ts), so it starts with sound after the Watch tap where allowed.
  // Instagram's embed controls its own sound.
  if (video.kind === "youtube") {
    return (
      <div className={video.vertical ? "video yt vertical" : "video yt"}>
        <iframe src={video.embed} title={`${artistNames(w)} choreography on YouTube`} allow="autoplay; encrypted-media; picture-in-picture; fullscreen" allowFullScreen referrerPolicy="strict-origin-when-cross-origin" />
        {close}
      </div>
    );
  }
  return (
    <div className="video ig">
      {/* Fit to frame: Instagram's embed puts the post in a white card (account header above, likes and caption below).
          The frame keeps the video's 4:5 shape and hides that header and footer, so the reel fills the card. */}
      <div className="igframe">
        <iframe src={video.embed} title={`${artistNames(w)} choreography on Instagram`} loading="lazy" scrolling="no" allow="autoplay; encrypted-media; picture-in-picture" allowFullScreen />
      </div>
      <a className="vopen" href={video.src} target="_blank" rel="noopener noreferrer">Open in Instagram ↗</a>
      {close}
    </div>
  );
}

/** An artist's name on the poster, linking to their page (/artists/<slug>). */
function ArtistLink({ name }: { name: string }) {
  const slug = artistSlug(name);
  return slug ? <a className="artistlink" href={`/artists/${slug}`} onClick={(e) => e.stopPropagation()}>{name}</a> : <>{name}</>;
}

/** One short line under a full workshop's button: the studio may still let people in at the door. */
function FullNote({ w }: { w: Workshop }) {
  const c = fullContact(w.studio, artistNames(w));
  return (
    <p className="fullnote">Walk-ins? <a href={c.href} {...(c.external ? { target: "_blank", rel: "noopener noreferrer" } : {})}>Ask the studio</a></p>
  );
}

/** Full-size poster over the page. Tap outside the image, press Esc or tap × to close. */
function PosterLightbox({ src, alt, onClose }: { src: string; alt: string; onClose: () => void }) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => { ref.current?.showModal(); }, []);
  return (
    <dialog ref={ref} className="lightbox" onClose={onClose} aria-label={alt} onClick={(e) => { if (e.target === e.currentTarget) ref.current?.close(); }}>
      {/* eslint-disable-next-line @next/next/no-img-element -- studio-uploaded poster from our own bucket */}
      <img src={src} alt={alt} />
      <button type="button" className="lightbox-x" onClick={() => ref.current?.close()} aria-label="Close poster">×</button>
    </dialog>
  );
}

/**
 * The top of a card: the studio's uploaded poster, or one drawn from the artist's initials. Both are 4:3 so the grid
 * stays even. The tags (top left), `share` (the share and Interested buttons, top right), the song and artist
 * (bottom left) and `action` (the Watch button, bottom right) sit on top.
 */
/** A small star on posters from studios not on cueD yet. Tapping it shows "Unclaimed"; tapping again, Escape or a tap elsewhere hides it. */
function UnclaimedTag() {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    if (!open) return;
    const away = (e: PointerEvent) => { if (!ref.current?.contains(e.target as Node)) setOpen(false); };
    const esc = (e: KeyboardEvent) => { if (e.key === "Escape") setOpen(false); };
    document.addEventListener("pointerdown", away);
    document.addEventListener("keydown", esc);
    return () => { document.removeEventListener("pointerdown", away); document.removeEventListener("keydown", esc); };
  }, [open]);
  return (
    <button ref={ref} type="button" className={open ? "tag unclaimed open" : "tag unclaimed"}
      aria-expanded={open} title="This studio isn't on cueD yet. Details are from its own website."
      aria-label="Unclaimed: this studio isn't on cueD yet. Details are from its own website."
      onClick={(e) => { e.stopPropagation(); setOpen((o) => !o); }}>
      <span aria-hidden="true">★</span>{open && <span className="ulbl" aria-hidden="true">Unclaimed</span>}
    </button>
  );
}

export function Poster({ w, action, share, live }: { w: Workshop; action?: React.ReactNode; share?: React.ReactNode; live?: boolean }) {
  const [zoom, setZoom] = useState(false);
  const src = cardImage(w);
  return (
    <div className={src ? "poster hasimg" : "poster drawn"} style={src ? undefined : { background: gradient(w.choreographer_name) }}>
      {src ? (
        <>
          {/* eslint-disable-next-line @next/next/no-img-element -- studio-uploaded poster from our own bucket */}
          <img className="pimg" src={src} alt="" loading="lazy" decoding="async" style={{ objectPosition: cardFocus(w) }} />
          <button type="button" className="pzoom" onClick={() => setZoom(true)} aria-label={`View ${w.choreographer_name}'s poster`} />
        </>
      ) : (
        <div className="pdraw" aria-hidden="true">
          <span className="pinit">{initials(w.choreographer_name)}</span>
        </div>
      )}
      <div className="ptop">
        <span className="tags">
          {live && <span className="tag live"><span className="livedot" aria-hidden="true" />Live now</span>}
          {w.trending && <span className="tag hot">Trending</span>}
          {w.is_sample && <span className="tag">Sample</span>}
          {w.external_source && <UnclaimedTag />}
        </span>
      </div>
      {/* Song and artist over the poster's dark lower edge. A missing song keeps its row with a muted stand-in. */}
      <div className="ptitle">
        <div className={w.song ? "song" : "song none"}><NoteIcon /><span>{w.song || "Song to be announced"}</span></div>
        {/* A collab shows both artists: "A × B". */}
        {/* Each name opens that artist's page (their classes at every studio, choreos and Follow). */}
        <p className="artist"><ArtistLink name={w.choreographer_name} />{w.collab_name && <><span className="collabx" aria-hidden="true"> × </span><span className="sr-only"> and </span><ArtistLink name={w.collab_name} /></>}</p>
      </div>
      {action}
      {share && <div className="pacts">{share}</div>}
      {zoom && src && <PosterLightbox src={src} alt={`Poster: ${artistNames(w)}${w.song ? `, ${w.song}` : ""}`} onClose={() => setZoom(false)} />}
    </div>
  );
}

/** "SAT" → "Sat", for the card's date line. */
const cap = (s: string) => s.charAt(0) + s.slice(1).toLowerCase();

/**
 * The "Watch choreo" hint: the first time cards with a video come into view on this device, the first one or two
 * of them show a pill beside the play button for about 2.5 s. After that it's remembered and never shown again.
 * It waits for the intro screen to finish, since cards under it count as "in view".
 */
const HINT_KEY = "cued:watch-hint";
const HINT_MS = 2500;
const HINT_MAX = 2;
let hintsStarted = 0;
function hintSeen() {
  try { return localStorage.getItem(HINT_KEY) === "1"; } catch { return true; }
}
const introShowing = () => !!document.querySelector(".intro") && document.documentElement.dataset.intro !== "seen";

function useWatchHint(ref: React.RefObject<HTMLElement | null>, enabled: boolean) {
  const [on, setOn] = useState(false);
  useEffect(() => {
    const el = ref.current;
    if (!enabled || !el || typeof IntersectionObserver === "undefined" || hintSeen()) return;
    let visible = false, timer = 0;
    const start = () => {
      if (!visible || timer || introShowing() || hintSeen() || hintsStarted >= HINT_MAX) return;
      hintsStarted++;
      io.disconnect();
      mo.disconnect();
      setOn(true);
      timer = window.setTimeout(() => {
        setOn(false);
        try { localStorage.setItem(HINT_KEY, "1"); } catch { /* private mode: it may show again, that's fine */ }
      }, HINT_MS);
    };
    const io = new IntersectionObserver((entries) => {
      visible = entries.some((e) => e.isIntersecting);
      start();
    }, { threshold: 0.6 });
    // The intro marks itself seen on <html> when it's gone: check again then.
    const mo = new MutationObserver(start);
    io.observe(el);
    mo.observe(document.documentElement, { attributes: true, attributeFilter: ["data-intro"] });
    return () => { io.disconnect(); mo.disconnect(); window.clearTimeout(timer); };
  }, [ref, enabled]);
  return on;
}

/** The site a link goes to ("www.yoactiv.com"), for analytics. */
function hostOf(url: string | null): string | null {
  try { return url ? new URL(url).hostname : null; } catch { return null; }
}

export function WorkshopCard({ w, children }: { w: Workshop; children?: React.ReactNode }) {
  // Sample listings without a video play the bundled placeholder clip; live listings without one have no Watch button.
  const video = parseVideo(w.video_url) ?? (w.is_sample ? SAMPLE_VIDEO : null);
  const [showVideo, setShowVideo] = useState(false);
  const [booking, setBooking] = useState(false);
  const [liked, setLiked] = useState(false);
  const sending = useRef<Promise<void>>(Promise.resolve());
  const [count, setCount] = useState(w.interested);
  const countRef = useRef(count);
  countRef.current = count;
  // The clock, once on the device (null while rendering on the server: the state worked out when the page was built is used).
  const [now, setNow] = useState<number | null>(null);
  // Built-in sample data (no database) has ids like "sample-3"; those hearts only count on this device.
  const localOnly = !/^[0-9a-f-]{36}$/i.test(w.id);
  const [filled, setFilled] = useState(w.seats_filled);
  const cardRef = useRef<HTMLElement>(null);
  // Analytics: the card counts as seen once at least half of it is on screen (once per page). Not for previews
  // (cards with `children`, in dashboards).
  useEffect(() => {
    const el = cardRef.current;
    if (!el || children || typeof IntersectionObserver === "undefined") return;
    const io = new IntersectionObserver((entries) => {
      if (entries.some((e) => e.isIntersecting)) { track("workshop_card_viewed", w); io.disconnect(); }
    }, { threshold: 0.5 });
    io.observe(el);
    return () => io.disconnect();
    // eslint-disable-next-line react-hooks/exhaustive-deps -- once per card; w changing doesn't make it a new view
  }, [w.id]);
  useEffect(() => {
    const mine = readLiked().includes(w.id);
    setLiked(mine);
    if (localOnly && mine) setCount(w.interested + 1); // keep this device's heart in the count after a reload
    // Back from "sign in" in the booking sheet: reopen it (see BookingSheet).
    const p = new URLSearchParams(window.location.search);
    if (p.get("book") === w.id) {
      setBooking(true);
      p.delete("book");
      const qs = p.toString();
      window.history.replaceState(null, "", qs ? `?${qs}` : window.location.pathname);
    }
  }, [w.id, w.interested, localOnly]);
  // Re-check every minute, so a card left open moves to "on now", "Class is over" and so on by itself.
  useEffect(() => {
    setNow(Date.now());
    const t = window.setInterval(() => setNow(Date.now()), 60_000);
    return () => window.clearInterval(t);
  }, []);
  // Only one reel plays at a time: opening one closes the rest.
  useEffect(() => {
    const onPlay = (e: Event) => { if ((e as CustomEvent<string>).detail !== w.id) setShowVideo(false); };
    window.addEventListener("cued:play", onPlay);
    return () => window.removeEventListener("cued:play", onPlay);
  }, [w.id]);
  const hint = useWatchHint(cardRef, Boolean(video) && !children);
  // Early bird / phase pricing (lib/price-tiers.ts): the price that holds now, and a line saying what it is.
  const price = priceNow({ ...w, seats_filled: filled }, now ?? Date.now());
  const priceLine = tierNote(price, now ?? Date.now());
  const urgent = tierUrgent(price, now ?? Date.now());
  const state: BookingState = now === null ? (w.booking_state ?? bookingState(w)) : bookingState({ ...w, seats_filled: filled }, now);

  function toggleVideo() {
    // Tell the other cards before changing state (never inside a state updater: that updates them mid-render).
    if (!showVideo) {
      window.dispatchEvent(new CustomEvent("cued:play", { detail: w.id }));
      track("reel_played", w, { video_kind: video?.kind ?? null });
    }
    setShowVideo(!showVideo);
  }

  function apply(on: boolean, delta: number) {
    setLiked(on);
    // Work out the new count from the ref (not inside a state updater: dispatching there updates the Trending row
    // mid-render). The ref also keeps quick taps correct before React re-renders.
    const n = Math.max(0, countRef.current + delta);
    countRef.current = n;
    setCount(n);
    window.dispatchEvent(new CustomEvent("cued:interest", { detail: { id: w.id, count: n } }));
    try {
      const ids = readLiked().filter((x) => x !== w.id);
      localStorage.setItem(KEY, JSON.stringify(on ? [...ids, w.id] : ids));
    } catch {}
  }

  function toggleInterest() {
    const next = !liked;
    apply(next, next ? 1 : -1);
    if (localOnly) return;
    // The server toggles, so quick taps must reach it in order: run them one after another.
    sending.current = sending.current.then(() => sendInterest(next));
  }

  async function sendInterest(next: boolean) {
    // keepalive: the tap still reaches the server if the dancer reloads or leaves straight away.
    const res = await fetch(`/api/v1/workshops/${w.id}/interest`, { method: "POST", keepalive: true, headers: { "content-type": "application/json" }, body: JSON.stringify({ client_id: clientId() }) })
      .catch((e: unknown) => (leaving || (e as Error)?.name === "AbortError" ? "aborted" as const : null));
    // Cut off by leaving the page: keep the heart (the keepalive request still goes through), don't undo it.
    if (res === "aborted") return;
    if (!res?.ok) { apply(!next, next ? -1 : 1); return; }
    // The server is the source of truth (this device's saved state can be out of date).
    const server = (await res.json().catch(() => null))?.interested;
    if (typeof server === "boolean" && server !== next) apply(server, server ? 2 : -2);
  }

  const d = dayParts(w.starts_at);
  const watch = video ? (
    <>
      <button type="button" className="watch" onClick={toggleVideo} aria-label={`Watch ${artistNames(w)}'s choreo`}><PlayIcon /><span className="lbl">Watch</span></button>
      {/* One-time hint (see useWatchHint): a second way to start the same video, so it's hidden from screen readers. */}
      {hint && <button type="button" className="watchhint" tabIndex={-1} aria-hidden="true" onClick={toggleVideo}>Watch choreo</button>}
    </>
  ) : null;
  // Previews (cards with `children`, in dashboards) have neither share nor Interested.
  const topButtons = children ? null : (
    <>
      <button type="button" className="ibtn" aria-pressed={liked} aria-label="Interested" onClick={toggleInterest}><HeartIcon />{count}</button>
      <ShareButton w={w} />
    </>
  );

  return (
    <article ref={cardRef} className="card" data-id={w.id} data-video={video?.kind ?? "none"}>
      {showVideo && video ? (
        // The poster (with the share and Interested buttons) comes back when the video is closed.
        <VideoPlayer w={w} video={video} onClose={toggleVideo} />
      ) : (
        <Poster w={w} share={topButtons} action={watch} live={now === null ? state === "on_now" : isLive(w, now)} />
      )}
      <div className="cbody">
        {/* Every card keeps the same rows, so cards line up at one height; a missing detail gets a muted stand-in. */}
        <p className="when">{cap(d.weekday)} {d.date} {cap(d.month)} · {fmtRange(w.starts_at, w.duration_minutes)}</p>
        <div className="where">
          <span><PinIcon /> {w.studio.name}{w.studio.area ? `, ${w.studio.area}` : ""}</span>
        </div>
        {/* A collab shows both handles. */}
        <span className="handles" aria-hidden={w.artist_instagram || w.collab_instagram ? undefined : true}>
          {[w.artist_instagram, w.collab_instagram].filter((h): h is string => !!h).map((h) => (
            <a key={h} className="handle" href={instagramProfileUrl(h)} target="_blank" rel="noopener noreferrer">@{h}</a>
          ))}
        </span>
        <FillBar filled={filled} capacity={w.capacity} />
        <div className="cfoot">
          <span className="price">{fmtINR(price.price)}{priceLine && <small className={urgent ? "tiernote urgent" : "tiernote"}>{priceLine}</small>}</span>
          {children ?? (
            <>
              {state === "over" || state === "removed" ? (
                <span className="book over" aria-disabled="true">Ended</span>
              ) : state === "full" ? (
                <span className="book" aria-disabled="true">Full</span>
              ) : w.external_source && w.registration_url ? (
                // Copied from a studio that hasn't joined cueD: it takes its own bookings, on its own site.
                <a className="book ext" href={w.registration_url} target="_blank" rel="noopener noreferrer nofollow" title="Booking happens on the studio's own website"
                  onClick={() => track("studio_site_clicked", w, { destination_host: hostOf(w.registration_url) })}>{/instagram\.com$/.test(hostOf(w.registration_url) ?? "") ? "Details on Instagram ↗" : "Book on studio site ↗"}</a>
              ) : w.booking_open === false ? (
                <span className="book soon" title="This studio isn't taking online bookings yet. Tap ♥ to show interest.">Opens soon</span>
              ) : (
                <button type="button" className="book" onClick={() => { setBooking(true); track("booking_started", w); }}>{state === "on_now" ? "Join now" : "Book"}</button>
              )}
            </>
          )}
        </div>
        {!children && (state === "full" ? <FullNote w={w} /> : <p className="fullnote" aria-hidden="true" />)}
      </div>
      {booking && <BookingSheet w={w} onClose={() => setBooking(false)} onBooked={() => setFilled((n) => n + 1)} />}
    </article>
  );
}
