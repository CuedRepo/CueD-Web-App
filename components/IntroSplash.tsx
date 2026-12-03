"use client";

import { useEffect, useRef, useState } from "react";
import { Stunt } from "./Stunt";

const KEY = "cued:intro";

/**
 * The opening screen on the home page: a white dancer spins a flare, "cue" rises in, the red "D" stamps down,
 * then a red curtain sweeps up into the home page. Once per browser tab session (sessionStorage); the inline
 * script in the root layout hides it before paint on later visits, so there's no flash.
 *
 * The whole timeline is CSS (globals.css, "Intro"), so it also plays and leaves without JavaScript. JS only
 * remembers it was seen, lets Enter / Esc / a tap skip it, and removes it from the page when it's done.
 * With reduced motion it shows the logo still and fades out quickly.
 */
export function IntroSplash() {
  const [state, setState] = useState<"on" | "out" | "gone">("on");
  const box = useRef<HTMLDivElement>(null);
  // Skipping restarts the exit with no delay. Once the red curtain has started (2.95 s into the intro's own CSS
  // timeline, which can be well ahead of hydration on a slow phone) it's already leaving, so a tap changes nothing.
  const skip = () => {
    const played = box.current?.getAnimations().find((a) => (a as CSSAnimation).animationName === "intro-out")?.currentTime;
    if (typeof played === "number" && played > 2800) return;
    setState((s) => (s === "on" ? "out" : s));
  };

  useEffect(() => {
    let seen = false;
    try { seen = sessionStorage.getItem(KEY) === "1"; } catch { /* private mode: just play it */ }
    if (seen || document.documentElement.dataset.intro === "seen") { setState("gone"); return; }
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const done = setTimeout(() => setState("gone"), reduced ? 1700 : 4500);
    const onKey = (e: KeyboardEvent) => { if (e.key === "Enter" || e.key === "Escape" || e.key === " ") skip(); };
    window.addEventListener("keydown", onKey);
    return () => { clearTimeout(done); window.removeEventListener("keydown", onKey); };
  }, []);

  useEffect(() => {
    if (state === "gone") {
      // Remembered once it has played (not on mount, so React's double effect run in development doesn't skip it).
      document.documentElement.dataset.intro = "seen";
      try { sessionStorage.setItem(KEY, "1"); } catch { /* fine */ }
    }
    if (state !== "out") return;
    const t = setTimeout(() => setState("gone"), 1100);
    return () => clearTimeout(t);
  }, [state]);

  if (state === "gone") return null;
  /* eslint-disable @next/next/no-img-element -- small decorative stickers from /public/brand, sized by CSS */
  return (
    <div ref={box} className={state === "out" ? "intro is-out" : "intro"} onClick={skip}>
      <div className="intro-glow" aria-hidden="true" />
      <img className="intro-sticker s1" src="/brand/star-halftone.webp" alt="" aria-hidden="true" />
      <img className="intro-sticker s2" src="/brand/star-stitched.webp" alt="" aria-hidden="true" />
      <img className="intro-sticker s3" src="/brand/headphones.webp" alt="" aria-hidden="true" />
      <div className="intro-center">
        <Stunt pose="flare" ghosts={3} motion="spin" className="intro-fig" swoosh={false} />
        <p className="intro-mark" aria-label="cueD">
          <span aria-hidden="true"><i>c</i><i>u</i><i>e</i><b>D</b></span>
        </p>
        <img className="intro-script" src="/brand/dance-script.webp" alt="" aria-hidden="true" />
        <p className="intro-line">One platform. <span>Every workshop, every studio, one tap.</span></p>
        <p className="intro-tag"><span>[Bengaluru]</span> dance workshops</p>
      </div>
      <button type="button" className="intro-skip" onClick={(e) => { e.stopPropagation(); skip(); }}>Enter →</button>
      <div className="intro-curtain" aria-hidden="true"><span>cue<b>D</b></span></div>
    </div>
  );
}
