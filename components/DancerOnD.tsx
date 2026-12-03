"use client";

import { useEffect, useRef } from "react";
import { Stunt } from "./Stunt";

/** Fired on window by the footer dancer when it scrolls into view (true) or out of view (false). */
export const FOOTER_VIEW_EVENT = "cued:footer-view";

/**
 * The footer dancer: sits on the big red D for about 6 s, jumps down beside it and dances on the same line as
 * "cueD", then climbs back (fades) and starts again. Lives inside the D, so it is sized in em and scales with
 * the wordmark. Each pose is its own SVG; globals.css ("Footer dancer") moves the box and shows one pose at a time.
 *
 * The routine is held (sitting on the D) while the footer is off screen and runs only once it's in view, so
 * whoever scrolls to the bottom always sees it sitting for a while before the jump.
 */
export function DancerOnD() {
  const ref = useRef<HTMLSpanElement>(null);
  useEffect(() => {
    const el = ref.current;
    if (!el || !("IntersectionObserver" in window)) { el?.classList.add("live"); return; }
    const io = new IntersectionObserver(([e]) => {
      el.classList.toggle("live", e.isIntersecting);
      window.dispatchEvent(new CustomEvent(FOOTER_VIEW_EVENT, { detail: e.isIntersecting }));
    }, { threshold: 0.6 });
    // Watch the whole wordmark (the dancer itself is tiny and moves around).
    io.observe(el.closest(".footmark") ?? el);
    return () => io.disconnect();
  }, []);
  return (
    <span ref={ref} className="dond" aria-hidden="true">
      {(["sit", "tuck", "crouch", "stepA", "stepB"] as const).map((p) => <Stunt key={p} pose={p} swoosh={false} className={`dond-${p}`} />)}
    </span>
  );
}
