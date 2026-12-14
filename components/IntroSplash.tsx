"use client";

import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { Stunt } from "./Stunt";

const KEY = "cued:intro";
/** Set by the header logo (LogoLink) just before it navigates home: play the intro again. */
export const REPLAY_KEY = "cued:intro-replay";
/** Fired by the header logo when the home page is already open. */
export const REPLAY_EVENT = "cued:intro";
/** The CSS timeline (globals.css, "Intro"): the red curtain starts at 6.8 s, the screen has lifted by 8.6 s. */
const CURTAIN_MS = 6800;
const DONE_MS = 8900;

/**
 * Puts the hopper's stops on the letters as this device actually draws them. The CSS defaults (globals.css,
 * .intro-walker) were measured on Helvetica Neue; a phone that draws the fallback font instead has letters of other
 * widths, so the dancer missed them. Reads each letter's box (offsets ignore the letters' rise-in transforms), the
 * baseline from a zero-size probe, and the x-height and cap height from the font itself.
 */
function placeHopper(mark: HTMLElement, walker: HTMLElement) {
  const letters = mark.querySelectorAll<HTMLElement>(":scope > i, :scope > b");
  const base = mark.querySelector<HTMLElement>(".iw-base");
  const ctx = document.createElement("canvas").getContext("2d");
  if (letters.length !== 4 || !base || !ctx) return;
  const cs = getComputedStyle(mark);
  ctx.font = `${cs.fontWeight} ${cs.fontSize} ${cs.fontFamily}`;
  const xHeight = ctx.measureText("x").actualBoundingBoxAscent;
  const capHeight = ctx.measureText("H").actualBoundingBoxAscent;
  if (!(xHeight > 0 && capHeight > 0)) return;
  const baseline = base.offsetTop;
  // Each letter's box includes its (negative) letter-spacing after the glyph: take it off to get the glyph's width.
  // The dancer stands on the middle of c, u and e, and sits 40% across the D, on its flat top edge.
  const at = (el: HTMLElement, share: number) => el.offsetLeft + (el.offsetWidth - (parseFloat(getComputedStyle(el).letterSpacing) || 0)) * share;
  const [c, u, e, d] = Array.from(letters, (el, i) => at(el, i === 3 ? 0.4 : 0.5));
  const px = (n: number) => `${n.toFixed(1)}px`;
  walker.style.setProperty("--xc", px(c));
  walker.style.setProperty("--xu", px(u));
  walker.style.setProperty("--xe", px(e));
  walker.style.setProperty("--xd", px(d));
  walker.style.setProperty("--xt", px(baseline - xHeight));
  walker.style.setProperty("--ct", px(baseline - capHeight));
}

/**
 * The opening screen on the home page: "cue" rises in letter by letter with a small white dancer hopping from
 * c to u to e as they appear, the red "D" stamps down and the dancer hops onto it and sits still (so the
 * lines below get the attention), then a red curtain sweeps up into the home page. It plays on the first visit in a browser tab session and
 * every time someone taps the cueD logo in the header. The inline script in the root layout hides it before
 * paint on other visits, so there's no flash.
 *
 * The timeline is CSS, so it also plays and leaves without JavaScript. JS remembers it was seen, replays it
 * from the logo, lets Enter / Esc / a tap skip it, and removes it from the page when it's done.
 */
export function IntroSplash() {
  const [state, setState] = useState<"on" | "out" | "gone">("on");
  // Bumped to replay: a new key remounts the markup, which restarts every CSS animation.
  const [run, setRun] = useState(0);
  const box = useRef<HTMLDivElement>(null);
  const mark = useRef<HTMLSpanElement>(null);
  const walker = useRef<HTMLSpanElement>(null);
  // Skipping restarts the exit with no delay. Once the red curtain has started (on the intro's own CSS clock,
  // which can be well ahead of hydration on a slow phone) it's already leaving, so a tap changes nothing.
  const skip = () => {
    const played = box.current?.getAnimations().find((a) => (a as CSSAnimation).animationName === "intro-out")?.currentTime;
    if (typeof played === "number" && played > CURTAIN_MS - 150) return;
    setState((s) => (s === "on" ? "out" : s));
  };

  // First mount: play unless already seen this session (and the logo didn't ask for a replay).
  useEffect(() => {
    let seen = false, replay = false;
    try {
      seen = sessionStorage.getItem(KEY) === "1";
      // Cleared when the intro finishes, not here: React runs this twice in development.
      replay = sessionStorage.getItem(REPLAY_KEY) === "1";
    } catch { /* private mode: just play it */ }
    if (replay) { delete document.documentElement.dataset.intro; window.scrollTo(0, 0); return; }
    if (seen || document.documentElement.dataset.intro === "seen") setState("gone");
  }, []);

  // The logo tapped while the home page is open: play it again from the start.
  useEffect(() => {
    const again = () => {
      try { sessionStorage.removeItem(REPLAY_KEY); } catch { /* fine */ }
      delete document.documentElement.dataset.intro;
      window.scrollTo(0, 0);
      setRun((n) => n + 1);
      setState("on");
    };
    window.addEventListener(REPLAY_EVENT, again);
    return () => window.removeEventListener(REPLAY_EVENT, again);
  }, []);

  useEffect(() => {
    if (state === "gone") {
      // Remembered once it has played (not on mount, so React's double effect run in development doesn't skip it).
      document.documentElement.dataset.intro = "seen";
      try { sessionStorage.setItem(KEY, "1"); sessionStorage.removeItem(REPLAY_KEY); } catch { /* fine */ }
      return;
    }
    const t = setTimeout(() => setState("gone"), state === "out" ? 1300 : DONE_MS);
    const onKey = (e: KeyboardEvent) => { if (e.key === "Enter" || e.key === "Escape") skip(); };
    window.addEventListener("keydown", onKey);
    return () => { clearTimeout(t); window.removeEventListener("keydown", onKey); };
  }, [state, run]);

  // Measure before the first paint, again once the web font has loaded (it can swap in after), and on resize.
  useLayoutEffect(() => {
    if (state === "gone") return;
    let live = true;
    const place = () => { if (live && mark.current && walker.current) placeHopper(mark.current, walker.current); };
    place();
    document.fonts?.ready.then(place);
    window.addEventListener("resize", place);
    return () => { live = false; window.removeEventListener("resize", place); };
  }, [state, run]);

  if (state === "gone") return null;
  /* eslint-disable @next/next/no-img-element -- small decorative stickers from /public/brand, sized by CSS */
  return (
    <div key={run} ref={box} className={state === "out" ? "intro is-out" : "intro"} onClick={skip}>
      <div className="intro-glow" aria-hidden="true" />
      <img className="intro-sticker s1" src="/brand/star-halftone.webp" alt="" aria-hidden="true" />
      <img className="intro-sticker s2" src="/brand/star-stitched.webp" alt="" aria-hidden="true" />
      <img className="intro-sticker s3" src="/brand/headphones.webp" alt="" aria-hidden="true" />
      <div className="intro-center">
        <p className="intro-mark" aria-label="cueD">
          <span aria-hidden="true" ref={mark}><i>c</i><i>u</i><i>e</i><b>D</b><span className="iw-base" />
            <span className="intro-walker" ref={walker}>
              {(["stand", "prep", "hop", "sit"] as const).map((p) => <Stunt key={p} pose={p} swoosh={false} className={`iw-${p}`} />)}
            </span>
          </span>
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
