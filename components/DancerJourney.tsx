"use client";

import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { Stunt } from "./Stunt";
import { FOOTER_VIEW_EVENT } from "./DancerOnD";

/**
 * The home page dancer's route: sits on the DANCE UP poster, jumps onto the first workshop card and grooves, jumps
 * down beside "Trending now" (under This week) and walks along that line, then vanishes. On phones the poster is
 * hidden, so the dancer only shows on the footer's D. If the
 * footer is on screen it then appears on the big D there (which sits for a while, then plays its own routine);
 * otherwise it starts again from the poster. Scrolling down to the footer also sends it straight to the D, and it
 * keeps dancing there while the footer is in view; once the footer is scrolled away it goes back to the poster.
 *
 * Every stop is measured from the page at the start of each run, so it follows the layout on any screen size, and
 * skips a stop that isn't on the page (no trending row, no cards). The dancer is drawn in page coordinates (portal
 * into <body>), so it scrolls with the content. Decorative: aria-hidden, no pointer events.
 */
const POSES = ["sit", "tuck", "crouch", "stepA", "stepB"] as const;
type PoseName = (typeof POSES)[number];
type Pt = { x: number; y: number };
// Fractions of the dancer's box (the Stunt viewBox is -10..210): where the seat and the feet are, and the middle.
const SEAT = 0.655, FEET = 0.943;

type Seg = { ms: number; at: (t: number) => { p: Pt; pose: PoseName; rot?: number; fade?: number } };

const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
const hold = (p: Pt, pose: PoseName, ms: number, rot = 0): Seg => ({ ms, at: () => ({ p, pose, rot }) });
const groove = (p: Pt, counts: number, beat = 300): Seg => ({
  ms: counts * beat, at: (t) => ({ p, pose: Math.floor(t * counts) % 2 ? "stepB" : "stepA" }),
});
function jump(a: Pt, b: Pt, w: number, fromRot = 0): Seg {
  const peak = Math.min(a.y, b.y) - Math.max(36, w * 0.9);
  const ms = Math.min(1300, 650 + Math.hypot(b.x - a.x, b.y - a.y) * 0.9);
  return {
    ms,
    at: (t) => {
      // Up to the peak and down again: two half parabolas meeting at the top.
      const up = a.y - peak, down = b.y - peak, k = up / (up + down || 1);
      const y = t < k ? peak + up * (1 - t / k) ** 2 : peak + down * ((t - k) / (1 - k)) ** 2;
      return { p: { x: lerp(a.x, b.x, t), y }, pose: "tuck", rot: lerp(fromRot, 0, Math.min(1, t * 3)) };
    },
  };
}
function walk(a: Pt, b: Pt): Seg {
  const ms = Math.max(1600, Math.min(5200, Math.abs(b.x - a.x) * 11));
  const beats = Math.max(4, Math.round(ms / 300));
  return { ms, at: (t) => {
    const n = Math.floor(t * beats);
    return { p: { x: lerp(a.x, b.x, t), y: a.y - (n % 2 ? 3 : 0) }, pose: n % 2 ? "stepB" : "stepA" };
  } };
}
const vanish = (p: Pt): Seg => ({ ms: 650, at: (t) => ({ p: { x: p.x, y: p.y - t * 18 }, pose: "stepA", fade: t }) });

/** The page position (feet or seat point) on the top edge of an element, at `fx` across it. */
function topAt(el: Element, fx: number): Pt {
  const r = el.getBoundingClientRect();
  return { x: r.left + scrollX + r.width * fx, y: r.top + scrollY };
}

export function DancerJourney() {
  const box = useRef<HTMLDivElement>(null);
  const [host, setHost] = useState<HTMLElement | null>(null);

  useEffect(() => {
    setHost(document.body);
    document.documentElement.classList.add("dj");
    return () => document.documentElement.classList.remove("dj");
  }, []);

  useEffect(() => {
    const el = box.current;
    if (!el || !host) return;
    let raf = 0, timer = 0, stopped = false, onFooter = false;
    const footer = () => document.querySelector<HTMLElement>("footer.site .footmark .dond");
    const footerInView = () => {
      const m = footer()?.closest(".footmark")?.getBoundingClientRect();
      return !!m && m.height > 0 && Math.min(m.bottom, innerHeight) - Math.max(m.top, 0) >= m.height * 0.6;
    };

    const run = () => {
      if (stopped || onFooter) return;
      // Wait while the intro covers the page, or the poster hasn't loaded yet.
      const poster = document.querySelector<HTMLElement>(".heroart .ha-a");
      if (document.querySelector(".intro") || !poster || !poster.offsetWidth) { timer = window.setTimeout(run, 600); return; }

      const w = Math.round(Math.max(46, Math.min(84, poster.offsetWidth * 0.3)));
      el.style.width = el.style.height = `${w}px`;

      // The poster is tilted: find a point on its tilted top edge, a little right of the middle.
      const r = poster.getBoundingClientRect();
      const deg = parseFloat(getComputedStyle(poster).rotate) || 0, th = (deg * Math.PI) / 180;
      const cx = r.left + scrollX + r.width / 2, cy = r.top + scrollY + r.height / 2, lt = poster.offsetWidth * 0.12, hh = poster.offsetHeight / 2;
      const seat = { x: cx + lt * Math.cos(th) + hh * Math.sin(th), y: cy + lt * Math.sin(th) - hh * Math.cos(th) };

      const segs: Seg[] = [hold(seat, "sit", 2400, deg)];
      let at = seat, rot = deg;
      const hop = (to: Pt) => { segs.push(jump(at, to, w, rot), hold(to, "crouch", 260)); at = to; rot = 0; };

      // The hero's search box, where a page has one (home's search floats at the bottom of the screen, so it's skipped).
      const search = document.querySelector(".stage .search");
      if (search) { hop(topAt(search, 0.78)); segs.push(groove(at, 4)); }

      // Then the first card, and then Trending, which sits under This week's cards.
      const card = document.querySelector("#results .cards > *");
      if (card) { hop(topAt(card, 0.5)); segs.push(groove(at, 6)); }

      const trend = document.querySelector("#results .trend");
      const head = document.querySelector("#results .sechead h2");
      if (trend && head) {
        // "Next to Trending now": on the line under the heading, from just after it, walking right.
        const hr = head.getBoundingClientRect(), tr = trend.getBoundingClientRect();
        const y = tr.top + scrollY - 4;
        const x0 = hr.right + scrollX + w * 0.8;
        const x1 = Math.min(tr.right, document.documentElement.clientWidth - 8) + scrollX - w * 0.7;
        hop({ x: x0, y });
        if (x1 > x0 + 40) { segs.push(walk(at, { x: x1, y })); at = { x: x1, y }; }
      }

      segs.push(vanish(at));

      const t0 = performance.now();
      el.style.visibility = "visible";
      const frame = (now: number) => {
        let t = now - t0;
        const seg = segs.find((g) => (t < g.ms ? true : ((t -= g.ms), false)));
        if (!seg) {
          el.style.visibility = "hidden";
          if (footerInView()) toFooter(); else timer = window.setTimeout(run, 1200);
          return;
        }
        const s = seg.at(Math.min(1, t / seg.ms));
        const top = s.pose === "sit" ? SEAT : FEET;
        el.style.transform = `translate(${s.p.x - w / 2}px, ${s.p.y - top * w}px) rotate(${s.rot ?? 0}deg) scale(${1 - (s.fade ?? 0) * 0.6})`;
        el.style.opacity = String(1 - (s.fade ?? 0));
        if (el.dataset.pose !== s.pose) el.dataset.pose = s.pose;
        raf = requestAnimationFrame(frame);
      };
      raf = requestAnimationFrame(frame);
    };

    // Off to the footer D: it pops up there, sits, then does its routine (globals.css, dond-move).
    const toFooter = () => {
      const f = footer();
      if (!f || stopped) return;
      onFooter = true;
      cancelAnimationFrame(raf); clearTimeout(timer);
      el.style.visibility = "hidden";
      f.classList.remove("dj-go"); void f.offsetWidth; f.classList.add("dj-go");
    };
    // The footer routine ended: go again while the footer is still in view, else back to the poster.
    const onFooterEnd = (e: AnimationEvent) => {
      const f = footer();
      if (!f || !onFooter || e.target !== f || e.animationName !== "dond-move") return;
      if (footerInView()) { toFooter(); return; }
      f.classList.remove("dj-go");
      onFooter = false;
      timer = window.setTimeout(run, 900);
    };
    // Scrolled down to the footer: the dancer leaves wherever it is on the page and appears on the D.
    const onFooterView = (e: Event) => { if ((e as CustomEvent<boolean>).detail && !onFooter && !document.querySelector(".intro")) toFooter(); };
    document.addEventListener("animationend", onFooterEnd);
    window.addEventListener(FOOTER_VIEW_EVENT, onFooterView);

    // A new layout (rotated phone, resized window): start the route again from the poster with fresh positions.
    let resizeT = 0;
    const onResize = () => {
      clearTimeout(resizeT);
      resizeT = window.setTimeout(() => { if (onFooter) return; cancelAnimationFrame(raf); clearTimeout(timer); el.style.visibility = "hidden"; run(); }, 300);
    };
    window.addEventListener("resize", onResize);
    timer = window.setTimeout(run, 400);
    return () => {
      stopped = true; cancelAnimationFrame(raf); clearTimeout(timer); clearTimeout(resizeT);
      window.removeEventListener("resize", onResize); footer()?.classList.remove("dj-go");
      document.removeEventListener("animationend", onFooterEnd); window.removeEventListener(FOOTER_VIEW_EVENT, onFooterView);
    };
  }, [host]);

  if (!host) return <div ref={box} hidden />;
  return createPortal(
    <div ref={box} className="dj-fig" aria-hidden="true" data-pose="sit">
      {POSES.map((p) => <Stunt key={p} pose={p} swoosh={false} className={`djp-${p}`} />)}
    </div>,
    host,
  );
}
