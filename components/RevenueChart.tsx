"use client";

import { useState } from "react";
import { shortINR, type RevenueWeek } from "@/lib/analytics";

// Indian digit grouping by hand, so the server and browser render the same text (no hydration mismatch).
const inr = (n: number) => {
  const s = String(Math.round(n));
  return "₹" + (s.length <= 3 ? s : s.slice(0, -3).replace(/\B(?=(\d{2})+(?!\d))/g, ",") + "," + s.slice(-3));
};

/** Rounds the top of the axis up to 1, 2, 2.5 or 5 × a power of ten, so the gridlines land on round amounts. */
function niceMax(v: number) {
  if (v <= 0) return 1000;
  const p = 10 ** Math.floor(Math.log10(v));
  return ([1, 2, 2.5, 5, 10].find((m) => m * p >= v) ?? 10) * p;
}

/**
 * Weekly money paid to the studio, as columns. Hover or focus a week for its amount and booking count.
 * `title`, `unit` and `empty` change the wording (the artist dashboard shows their estimated share per week).
 */
export function RevenueChart({ weeks, title, unit = "paid booking", empty }: { weeks: RevenueWeek[]; title?: string; unit?: string; empty?: string }) {
  const [active, setActive] = useState<number | null>(null);
  const total = weeks.reduce((n, w) => n + w.inr, 0);
  const count = weeks.reduce((n, w) => n + w.bookings, 0);
  const top = niceMax(Math.max(...weeks.map((w) => w.inr)));
  const ticks = [top, top / 2, 0];
  const n = weeks.length;
  const a = active == null ? null : weeks[active];

  return (
    <figure className="panel chart">
      <figcaption className="chart-head">
        <span>{title ?? `Revenue · last ${n} weeks`}</span>
        <b>{inr(total)}</b>
        <span className="fine">{count} {unit}{count === 1 ? "" : "s"}</span>
      </figcaption>
      {total === 0 ? (
        <p className="fine chart-empty">{empty ?? `No paid bookings in the last ${n} weeks yet. Each week's takings show up here.`}</p>
      ) : (
        <div className="rev">
          <div className="rev-axis" aria-hidden="true">{ticks.map((t) => <span key={t}>{t ? shortINR(t) : "0"}</span>)}</div>
          <div className="rev-plot" onMouseLeave={() => setActive(null)}>
            {ticks.map((t) => <i key={t} className="rev-grid" style={{ bottom: `${(t / top) * 100}%` }} aria-hidden="true" />)}
            {weeks.map((w, i) => {
              const label = `${i === n - 1 ? "This week (so far)" : "Week of " + w.label}: ${inr(w.inr)} from ${w.bookings} booking${w.bookings === 1 ? "" : "s"}`;
              return (
                <div
                  key={w.week}
                  className={`rev-col${active === i ? " on" : ""}`}
                  tabIndex={0}
                  aria-label={label}
                  onMouseEnter={() => setActive(i)}
                  onFocus={() => setActive(i)}
                  onBlur={() => setActive(null)}
                >
                  <span className="rev-bar" style={{ height: `${(w.inr / top) * 100}%` }} />
                </div>
              );
            })}
            {a && active != null && (
              <div
                className="chart-tip"
                role="status"
                style={{ left: `${((active + 0.5) / n) * 100}%`, transform: active < 2 ? "translateX(-15%)" : active > n - 3 ? "translateX(-85%)" : "translateX(-50%)" }}
              >
                <span>{active === n - 1 ? "This week (so far)" : "Week of " + a.label}</span>
                <b>{inr(a.inr)}</b>
                <span>{a.bookings} booking{a.bookings === 1 ? "" : "s"}</span>
              </div>
            )}
          </div>
          <div className="rev-x" aria-hidden="true">
            {weeks.map((w, i) => <span key={w.week}>{(n - 1 - i) % 3 === 0 ? (i === n - 1 ? "This wk" : w.label) : ""}</span>)}
          </div>
        </div>
      )}
    </figure>
  );
}
