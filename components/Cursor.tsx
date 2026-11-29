"use client";

import { useEffect, useRef } from "react";

const CLICKABLE = "a[href], button:not(:disabled), [role='button'], [role='tab'], summary, label, select, .tcard";
const TYPING = "input:not([type='hidden']):not([type='checkbox']):not([type='radio']):not([type='submit']), textarea, [contenteditable='true']";

/**
 * A soft ring that trails the mouse: it grows and fills over anything clickable, pinches on click and
 * steps aside over text fields. The normal pointer stays, so precision is never lost.
 * Mouse and trackpad only: off on touch screens and for people who ask for reduced motion.
 */
export function Cursor() {
  const ring = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const el = ring.current;
    if (!el) return;
    const fine = window.matchMedia("(hover: hover) and (pointer: fine)");
    const calm = window.matchMedia("(prefers-reduced-motion: reduce)");
    if (!fine.matches || calm.matches) return;

    let x = -100, y = -100, rx = x, ry = y, frame = 0;
    const tick = () => {
      rx += (x - rx) * 0.22;
      ry += (y - ry) * 0.22;
      el.style.transform = `translate3d(${rx}px, ${ry}px, 0)`;
      frame = Math.abs(x - rx) + Math.abs(y - ry) > 0.1 ? requestAnimationFrame(tick) : 0;
    };
    const move = (e: PointerEvent) => {
      if (e.pointerType !== "mouse") return;
      x = e.clientX; y = e.clientY;
      if (!el.dataset.on) { rx = x; ry = y; el.dataset.on = "1"; }
      const t = e.target instanceof Element ? e.target : null;
      el.dataset.state = t?.closest(TYPING) ? "text" : t?.closest(CLICKABLE) ? "hover" : "";
      if (!frame) frame = requestAnimationFrame(tick);
    };
    const down = () => { el.dataset.down = "1"; };
    const up = () => { delete el.dataset.down; };
    const leave = () => { delete el.dataset.on; };

    window.addEventListener("pointermove", move, { passive: true });
    window.addEventListener("pointerdown", down);
    window.addEventListener("pointerup", up);
    document.documentElement.addEventListener("pointerleave", leave);
    return () => {
      cancelAnimationFrame(frame);
      window.removeEventListener("pointermove", move);
      window.removeEventListener("pointerdown", down);
      window.removeEventListener("pointerup", up);
      document.documentElement.removeEventListener("pointerleave", leave);
    };
  }, []);

  return <div ref={ring} className="cursor-ring" aria-hidden="true"><i /></div>;
}
