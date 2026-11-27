"use client";

import { useEffect, useMemo, useState } from "react";
import type { Studio, Workshop } from "@/lib/types";
import { LEVELS } from "@/lib/types";
import { addDays, daysFromToday, fmtDay, fmtShort, istDay, weekStart } from "@/lib/format";
import { gradient, initials } from "@/lib/styles";
import { WorkshopCard } from "./WorkshopCard";
import { SearchIcon } from "./Icons";

const WHEN = [
  ["all", "Any day"],
  ["weekend", "Weekend"],
  ["week", "7 days"],
  ["month", "30 days"],
] as const;
type When = (typeof WHEN)[number][0];
type Filters = { q: string; when: When; styles: string[]; level: string; studio: string; choreo: string };
const EMPTY: Filters = { q: "", when: "all", styles: [], level: "", studio: "", choreo: "" };

/** True if the day falls in this weekend (Fri–Sun), or the coming one on a weekday. */
function inThisWeekend(day: string) {
  const d = daysFromToday(day);
  const dow = new Date(istDay(new Date()) + "T12:00:00Z").getUTCDay(); // 0 Sun .. 6 Sat
  const start = dow === 0 || dow >= 5 ? 0 : 5 - dow;
  const end = dow === 0 ? 0 : 7 - dow;
  return d >= start && d <= end;
}

function readUrl(): Filters {
  const p = new URLSearchParams(window.location.search);
  const when = (p.get("when") as When) || "all";
  return {
    q: p.get("q") ?? "",
    when: WHEN.some(([v]) => v === when) ? when : "all",
    styles: p.get("style") ? p.get("style")!.split(",") : [],
    level: p.get("level") ?? "",
    studio: p.get("studio") ?? "",
    choreo: p.get("artist") ?? "",
  };
}

export function WorkshopBrowser({ workshops, studios, lockStudio, hero, top }: { workshops: Workshop[]; studios: Studio[]; lockStudio?: string; hero?: React.ReactNode; top?: React.ReactNode }) {
  const [f, setF] = useState<Filters>(EMPTY);
  const [more, setMore] = useState(false);
  useEffect(() => setF(readUrl()), []);
  useEffect(() => {
    const p = new URLSearchParams();
    if (f.q) p.set("q", f.q);
    if (f.when !== "all") p.set("when", f.when);
    if (f.styles.length) p.set("style", f.styles.join(","));
    if (f.level) p.set("level", f.level);
    if (f.studio && !lockStudio) p.set("studio", f.studio);
    if (f.choreo) p.set("artist", f.choreo);
    const qs = p.toString();
    window.history.replaceState(null, "", qs ? `?${qs}` : window.location.pathname);
  }, [f, lockStudio]);

  const styles = useMemo(() => [...new Set(workshops.map((w) => w.style))].sort(), [workshops]);
  const artists = useMemo(() => [...new Set(workshops.map((w) => w.choreographer_name))].sort(), [workshops]);
  const extraCount = f.styles.length + (f.level ? 1 : 0) + (f.choreo ? 1 : 0) + (f.studio && !lockStudio ? 1 : 0);
  const filtersOn = Boolean(f.q || f.when !== "all" || f.styles.length || f.level || f.studio || f.choreo);

  const list = workshops.filter((w) => {
    const day = istDay(w.starts_at);
    const d = daysFromToday(day);
    if (f.when === "weekend" && !inThisWeekend(day)) return false;
    if (f.when === "week" && d > 7) return false;
    if (f.when === "month" && d > 30) return false;
    if (f.styles.length && !f.styles.includes(w.style)) return false;
    if (f.level && w.level !== f.level) return false;
    if (f.studio && w.studio.slug !== f.studio) return false;
    if (f.choreo && w.choreographer_name !== f.choreo) return false;
    if (f.q) {
      const hay = `${w.title} ${w.choreographer_name} ${w.style} ${w.studio.name} ${w.song ?? ""}`.toLowerCase();
      if (!f.q.toLowerCase().split(/\s+/).every((t) => hay.includes(t))) return false;
    }
    return true;
  });

  const weeks = new Map<string, Workshop[]>();
  for (const w of list) {
    const k = weekStart(istDay(w.starts_at));
    weeks.set(k, [...(weeks.get(k) ?? []), w]);
  }
  const thisWeek = weekStart(istDay(new Date()));
  const trending = workshops.filter((w) => w.trending).sort((a, b) => b.interested - a.interested).slice(0, 5);
  const weekendCount = workshops.filter((w) => inThisWeekend(istDay(w.starts_at))).length;

  return (
    <>
      <section className="stage">
        <div className="wrap hero">
          {hero ?? <h1>Find your <span>main character</span> moment</h1>}
          <div className="searchrow">
            <label className="search" htmlFor="q">
              <SearchIcon />
              <input id="q" type="search" placeholder="Search artists, styles, songs" value={f.q} onChange={(e) => setF({ ...f, q: e.target.value })} />
            </label>
            {workshops.some((w) => w.is_sample) && <span className="samplepill" title="Studios are real. Workshops, artists, songs and numbers are placeholders.">Sample listings</span>}
          </div>
          <div className="stats">
            <div><b>{workshops.length}</b>workshops</div>
            <div><b>{artists.length}</b>artists</div>
            {!lockStudio && <div><b>{studios.length}</b>studios</div>}
            <div><b>{weekendCount}</b>this weekend</div>
          </div>
          {!lockStudio && studios.length > 0 && (
            <nav className="studiorow" aria-label="Studios">
              <span className="studiorow-label">Studios</span>
              <div className="studiorow-list">
                {studios.map((s) => {
                  const n = workshops.filter((w) => w.studio.slug === s.slug).length;
                  return (
                    <a key={s.slug} className="studiochip" href={`/studios/${s.slug}`}>
                      <span className="av" style={{ background: gradient(s.name) }}>{initials(s.name)}</span>
                      <span><b>{s.name}</b><small>{s.area ? `${s.area} · ` : ""}{n} upcoming</small></span>
                    </a>
                  );
                })}
                <a className="studiochip all" href="/studios">Map of all studios →</a>
              </div>
            </nav>
          )}
        </div>
      </section>

      <div className="filterbar">
        <div className="wrap fb" aria-label="Filters">
          <div className="whenseg" role="group" aria-label="When">
            {WHEN.map(([v, label]) => (
              <button key={v} type="button" aria-pressed={f.when === v} onClick={() => setF({ ...f, when: v })}>{label}</button>
            ))}
          </div>
          <button type="button" className="chip stylebtn" aria-expanded={more} aria-controls="morefilters" onClick={() => setMore(!more)}>
            Filters{extraCount ? ` · ${extraCount}` : ""} <span aria-hidden="true">{more ? "▴" : "▾"}</span>
          </button>
          {filtersOn && <button type="button" className="clear" onClick={() => setF(EMPTY)}>Reset</button>}
        </div>
        <div className="wrap stylepanel" id="morefilters" hidden={!more}>
          {styles.map((s) => (
            <button key={s} type="button" className="chip" aria-pressed={f.styles.includes(s)}
              onClick={() => setF({ ...f, styles: f.styles.includes(s) ? f.styles.filter((x) => x !== s) : [...f.styles, s] })}>
              <i className="dot" style={{ background: gradient(s) }} />{s}
            </button>
          ))}
          <select id="artist" aria-label="Artist" value={f.choreo} onChange={(e) => setF({ ...f, choreo: e.target.value })}>
            <option value="">All artists</option>
            {artists.map((c) => <option key={c}>{c}</option>)}
          </select>
          <select id="level" aria-label="Level" value={f.level} onChange={(e) => setF({ ...f, level: e.target.value })}>
            <option value="">Any level</option>
            {LEVELS.map((l) => <option key={l}>{l}</option>)}
          </select>
        </div>
      </div>

      <main className="wrap">
        {top}
        {!filtersOn && trending.length > 0 && (
          <section className="sect" aria-label="Trending">
            <div className="sechead"><h2>Trending now</h2><span>most loved this week</span></div>
            <div className="trend">
              {trending.map((w, i) => (
                <button key={w.id} type="button" className="tcard" style={{ background: gradient(w.style) }} onClick={() => setF({ ...EMPTY, choreo: w.choreographer_name })}>
                  <span className="heat">♥ {w.interested}</span>
                  <span className="rank">{i + 1}</span>
                  <span><b>{w.choreographer_name}</b><small>{w.style} · {w.studio.name} · {fmtDay(istDay(w.starts_at))}</small></span>
                </button>
              ))}
            </div>
          </section>
        )}
        {list.length === 0 && <div className="empty">Nothing matches yet. Try fewer filters.</div>}
        {[...weeks.entries()].map(([wk, ws]) => {
          const diff = Math.round((Date.parse(wk) - Date.parse(thisWeek)) / (7 * 86_400_000));
          const label = diff === 0 ? "This week" : diff === 1 ? "Next week" : `Week of ${fmtShort(wk)}`;
          const names = [...new Set(ws.map((w) => w.choreographer_name))];
          return (
            <section className="week" key={wk}>
              <div className="weekhead">
                <h2>{label}</h2>
                <span className="range">{fmtShort(wk)} – {fmtShort(addDays(wk, 6))} · {ws.length} workshop{ws.length === 1 ? "" : "s"}</span>
                <span className="faces" aria-label={`Artists: ${names.join(", ")}`}>
                  {names.slice(0, 6).map((n) => (
                    <span key={n} className="face" title={n} style={{ background: gradient(ws.find((w) => w.choreographer_name === n)!.style) }}>{initials(n)}</span>
                  ))}
                </span>
              </div>
              <div className="cards">{ws.map((w) => <WorkshopCard key={w.id} w={w} />)}</div>
            </section>
          );
        })}
      </main>
    </>
  );
}
