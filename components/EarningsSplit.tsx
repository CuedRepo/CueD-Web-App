"use client";

import { useState } from "react";

// Indian digit grouping by hand, so server and browser render the same text.
const inr = (n: number) => {
  const s = String(Math.round(n));
  return "₹" + (s.length <= 3 ? s : s.slice(0, -3).replace(/\B(?=(\d{2})+(?!\d))/g, ",") + "," + s.slice(-3));
};

type Slice = { key: "artist" | "studio"; label: string; inr: number };

/**
 * Artist vs studio earnings as a donut, with a labelled legend (amounts and shares, so colour is never alone).
 * Hover or focus a slice (or its legend row) to see it in the centre.
 */
export function EarningsSplit({ artistInr, studioInr, artistPercent, onlineInr, atStudioInr, offlineInr = 0, offlineSpots = 0, note, labels, title, empty }: {
  artistInr: number; studioInr: number; artistPercent: number; onlineInr: number; atStudioInr: number;
  /** Estimate for spots the studio filled by hand (sold outside cueD). */
  offlineInr?: number; offlineSpots?: number; note?: string;
  /** Slice names (default Artist / Studio), heading and empty text, e.g. "You" / "Studios" on the artist dashboard. */
  labels?: { artist: string; studio: string }; title?: string; empty?: string;
}) {
  // Where the money comes from, in plain words: only the parts that are there.
  const parts = [
    onlineInr ? `${inr(onlineInr)} paid online` : null,
    atStudioInr ? `${inr(atStudioInr)} to collect at the studio` : null,
    offlineInr ? `about ${inr(offlineInr)} from ${offlineSpots} spot${offlineSpots === 1 ? "" : "s"} sold outside cueD` : null,
  ].filter(Boolean);
  const [active, setActive] = useState<Slice["key"] | null>(null);
  const total = artistInr + studioInr;
  const slices: Slice[] = [
    { key: "artist", label: labels?.artist ?? "Artist", inr: artistInr },
    { key: "studio", label: labels?.studio ?? "Studio", inr: studioInr },
  ];
  // Donut: radius 40, circumference C. Each slice is a dash; a 2-unit gap separates the slices when both exist.
  const C = 2 * Math.PI * 40;
  const both = artistInr > 0 && studioInr > 0;
  const gap = both ? 2 : 0;
  let offset = 0;
  const arcs = slices.map((s) => {
    const len = total ? (s.inr / total) * C : 0;
    const arc = { ...s, dash: Math.max(0, len - gap), offset };
    offset += len;
    return arc;
  });
  const shown = slices.find((s) => s.key === active);
  const pct = (n: number) => (total ? Math.round((n / total) * 100) : 0);

  return (
    <figure className="panel chart">
      <figcaption className="chart-head">
        <span>{title ?? `Earnings split · artist ${artistPercent}% / studio ${100 - artistPercent}%`}</span>
        <b>{inr(total)}</b>
        <span className="fine">{parts.length > 1 || offlineInr || atStudioInr ? parts.join(" + ") : note ?? "workshop price after coupons, before any fees"}</span>
      </figcaption>
      {total === 0 ? (
        <p className="fine chart-empty">{empty ?? "No earnings yet. The split shows here once dancers book, or once you fill spots on a paid workshop."}</p>
      ) : (
        <div className="donutwrap">
          <div className="donut" onMouseLeave={() => setActive(null)}>
            <svg viewBox="0 0 100 100" role="img" aria-label={`${slices[0].label} ${inr(artistInr)} (${pct(artistInr)}%), ${slices[1].label} ${inr(studioInr)} (${pct(studioInr)}%)`}>
              <circle cx="50" cy="50" r="40" className="donut-track" />
              {arcs.filter((a) => a.dash > 0).map((a) => (
                <circle key={a.key} cx="50" cy="50" r="40" className={`donut-arc d-${a.key}${active && active !== a.key ? " dim" : ""}`}
                  strokeDasharray={`${a.dash} ${C - a.dash}`} strokeDashoffset={-a.offset} transform="rotate(-90 50 50)"
                  onMouseEnter={() => setActive(a.key)} />
              ))}
              {/* Each slice's share written on the slice itself (left off slices too thin to hold it). */}
              {arcs.filter((a) => total && a.inr / total >= 0.08).map((a) => {
                const mid = ((a.offset + (a.dash + gap) / 2) / C) * 2 * Math.PI - Math.PI / 2;
                return (
                  <text key={`t-${a.key}`} x={50 + 40 * Math.cos(mid)} y={50 + 40 * Math.sin(mid)} className="donut-pct" textAnchor="middle" dominantBaseline="central">
                    {pct(a.inr)}%
                  </text>
                );
              })}
            </svg>
            <div className="donut-mid" aria-hidden="true">
              <span>{shown ? shown.label : "Total"}</span>
              <b>{inr(shown ? shown.inr : total)}</b>
              {shown && <span>{pct(shown.inr)}%</span>}
            </div>
          </div>
          <ul className="split-legend">
            {slices.map((s) => (
              <li key={s.key} tabIndex={0} onMouseEnter={() => setActive(s.key)} onMouseLeave={() => setActive(null)} onFocus={() => setActive(s.key)} onBlur={() => setActive(null)}>
                <i className={`d-${s.key}`} aria-hidden="true" />{s.label}<b>{inr(s.inr)} · {pct(s.inr)}%</b>
              </li>
            ))}
          </ul>
        </div>
      )}
    </figure>
  );
}

/**
 * Each artist's share across the studio's workshops, as labelled bars. With `title` / `noun` / `empty` it also shows an
 * artist's share per studio on their own dashboard.
 */
export function ArtistEarnings({ rows, title = "Artist earnings", noun = ["artist", "artists"], empty = "No artist earnings yet." }: {
  rows: { name: string; artistInr: number; totalInr: number; bookings: number }[]; title?: string; noun?: [string, string]; empty?: string;
}) {
  const top = Math.max(1, ...rows.map((r) => r.artistInr));
  return (
    <figure className="panel chart">
      <figcaption className="chart-head">
        <span>{title}</span>
        <b>{inr(rows.reduce((n, r) => n + r.artistInr, 0))}</b>
        <span className="fine">{rows.length} {rows.length === 1 ? noun[0] : noun[1]}</span>
      </figcaption>
      {rows.length === 0 ? (
        <p className="fine chart-empty">{empty}</p>
      ) : (
        <ul className="fill">
          {rows.slice(0, 8).map((r) => (
            <li key={r.name} title={`${r.name}: ${inr(r.artistInr)} of ${inr(r.totalInr)} from ${r.bookings} spot${r.bookings === 1 ? "" : "s"}`}>
              <span className="fill-name"><b>{r.name}</b> {r.bookings} spot{r.bookings === 1 ? "" : "s"}</span>
              <span className="fill-track"><span className="fill-bar d-artist" style={{ width: `${(r.artistInr / top) * 100}%` }} /></span>
              <span className="fill-val">{inr(r.artistInr)}</span>
            </li>
          ))}
        </ul>
      )}
    </figure>
  );
}
