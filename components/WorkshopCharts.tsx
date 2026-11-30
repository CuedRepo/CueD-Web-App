"use client";

import { useState } from "react";
import type { DayPoint, SourceSplit } from "@/lib/studio-stats";

/** Rounds the top of the axis up to 1, 2, 2.5 or 5 × a power of ten (same rule as RevenueChart). */
function niceMax(v: number) {
  if (v <= 4) return Math.max(v, 1) <= 2 ? 2 : 4;
  const p = 10 ** Math.floor(Math.log10(v));
  return ([1, 2, 2.5, 5, 10].find((m) => m * p >= v) ?? 10) * p;
}

/** Cumulative registrations, one point per day from publish to start. Hover or focus the plot for each day's count. */
export function RegistrationsChart({ points }: { points: DayPoint[] }) {
  const [active, setActive] = useState<number | null>(null);
  const n = points.length;
  const total = n ? points[n - 1].total : 0;
  const top = niceMax(total);
  const x = (i: number) => (n <= 1 ? 50 : (i / (n - 1)) * 100);
  const y = (v: number) => 100 - (v / top) * 100;
  const line = points.map((p, i) => `${x(i)},${y(p.total)}`).join(" ");
  const a = active == null ? null : points[active];
  return (
    <figure className="panel chart">
      <figcaption className="chart-head">
        <span>Registrations over time</span>
        <b>{total}</b>
        <span className="fine">{n > 1 ? `${points[0].label} to ${points[n - 1].label}` : "since it was published"}</span>
      </figcaption>
      {total === 0 ? (
        <p className="fine chart-empty">No registrations yet. Each booking shows up here on the day it comes in.</p>
      ) : (
        <div className="rev regline">
          <div className="rev-axis" aria-hidden="true"><span>{top}</span><span>{top / 2}</span><span>0</span></div>
          <div className="rev-plot" onMouseLeave={() => setActive(null)}
            onMouseMove={(e) => { const r = e.currentTarget.getBoundingClientRect(); setActive(Math.max(0, Math.min(n - 1, Math.round(((e.clientX - r.left) / r.width) * (n - 1))))); }}
            tabIndex={0} role="img" aria-label={`Registrations rose to ${total} by ${points[n - 1].label}. Use the arrow keys for each day.`}
            onKeyDown={(e) => { if (e.key === "ArrowRight" || e.key === "ArrowLeft") { e.preventDefault(); setActive((i) => Math.max(0, Math.min(n - 1, (i ?? n - 1) + (e.key === "ArrowRight" ? 1 : -1)))); } }}
            onBlur={() => setActive(null)}>
            {[top, top / 2, 0].map((t) => <i key={t} className="rev-grid" style={{ bottom: `${(t / top) * 100}%` }} aria-hidden="true" />)}
            <svg className="regline-svg" viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">
              <polygon points={`0,100 ${line} 100,100`} className="regline-area" />
              <polyline points={line} className="regline-line" vectorEffect="non-scaling-stroke" />
              {a && <line x1={x(active!)} x2={x(active!)} y1="0" y2="100" className="regline-cross" vectorEffect="non-scaling-stroke" />}
            </svg>
            {a && <span className="regline-dot" style={{ left: `${x(active!)}%`, bottom: `${(a.total / top) * 100}%` }} aria-hidden="true" />}
            {a && (
              <div className="chart-tip" role="status" style={{ left: `${x(active!)}%`, transform: active! < n * 0.2 ? "translateX(-15%)" : active! > n * 0.8 ? "translateX(-85%)" : "translateX(-50%)" }}>
                <span>{a.label}</span>
                <b>{a.total} total</b>
                <span>{a.added ? `+${a.added} that day` : "none that day"}</span>
              </div>
            )}
          </div>
          <div className="rev-x regline-x" aria-hidden="true"><span>{points[0].label}</span><span>{n > 1 ? points[n - 1].label : ""}</span></div>
        </div>
      )}
    </figure>
  );
}

/** Spots filled against capacity, as a half-circle gauge. */
export function FillGauge({ filled, capacity }: { filled: number; capacity: number | null }) {
  const pct = capacity ? Math.min(100, Math.round((filled / capacity) * 100)) : null;
  // Half circle of radius 40 centred at (50, 50): length π·40.
  const len = Math.PI * 40;
  return (
    <figure className="panel chart">
      <figcaption className="chart-head">
        <span>Spots filled</span>
        <b>{capacity ? `${filled} / ${capacity}` : filled}</b>
        <span className="fine">{capacity ? (filled >= capacity ? "Full" : `${capacity - filled} left`) : "No capacity set"}</span>
      </figcaption>
      {pct == null ? (
        <p className="fine chart-empty">Set a capacity on this workshop to see how full it is.</p>
      ) : (
        <div className="gauge" role="img" aria-label={`${pct}% full`}>
          <svg viewBox="0 0 100 56" aria-hidden="true">
            <path d="M10 50 A40 40 0 0 1 90 50" className="gauge-track" />
            <path d="M10 50 A40 40 0 0 1 90 50" className="gauge-bar" style={{ strokeDasharray: `${(pct / 100) * len} ${len}` }} />
          </svg>
          <b>{pct}%</b>
        </div>
      )}
    </figure>
  );
}

const SOURCES: [keyof SourceSplit, string][] = [["web", "Website"], ["android", "Android app"], ["ios", "iOS app"]];

/** Where bookings came from: one stacked bar plus a labelled legend (counts and shares, so colour is never alone). */
export function SourceSplitChart({ sources }: { sources: SourceSplit }) {
  const total = sources.web + sources.android + sources.ios;
  const shown = SOURCES.filter(([k]) => sources[k] > 0 || k !== "ios");
  return (
    <figure className="panel chart">
      <figcaption className="chart-head">
        <span>Where bookings came from</span>
        <b>{total}</b>
        <span className="fine">booking{total === 1 ? "" : "s"}</span>
      </figcaption>
      {total === 0 ? (
        <p className="fine chart-empty">No bookings yet.</p>
      ) : (
        <>
          <div className="split" role="img" aria-label={SOURCES.map(([k, l]) => `${l} ${sources[k]}`).join(", ")}>
            {SOURCES.filter(([k]) => sources[k] > 0).map(([k, l]) => (
              <span key={k} className={`split-seg s-${k}`} style={{ flexGrow: sources[k] }} title={`${l}: ${sources[k]}`} />
            ))}
          </div>
          <ul className="split-legend">
            {shown.map(([k, l]) => (
              <li key={k}><i className={`s-${k}`} aria-hidden="true" />{l}<b>{sources[k]} · {Math.round((sources[k] / total) * 100)}%</b></li>
            ))}
          </ul>
        </>
      )}
    </figure>
  );
}
