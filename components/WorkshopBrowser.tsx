"use client";

import { useEffect, useMemo, useState } from "react";
import type { Workshop, Studio } from "@/lib/types";
import { LEVELS } from "@/lib/types";
import { daysFromToday, fmtDay, istDay } from "@/lib/format";
import { WorkshopCard } from "./WorkshopCard";

const WHEN = [
  ["all", "Any date"],
  ["weekend", "This weekend"],
  ["week", "Next 7 days"],
  ["month", "Next 30 days"],
] as const;
type When = (typeof WHEN)[number][0];

type Filters = { q: string; when: When; styles: string[]; levels: string[]; studio: string; choreo: string };
const EMPTY: Filters = { q: "", when: "all", styles: [], levels: [], studio: "", choreo: "" };

const addDays = (day: string, n: number) => new Date(Date.parse(day + "T00:00:00Z") + n * 86_400_000).toISOString().slice(0, 10);
/** Monday of the week containing the given YYYY-MM-DD. */
const weekStart = (day: string) => addDays(day, -((new Date(day + "T00:00:00Z").getUTCDay() + 6) % 7));
const fmtShort = (day: string) => new Date(day + "T00:00:00Z").toLocaleDateString("en-IN", { timeZone: "UTC", day: "numeric", month: "short" });

/** Days until the coming Saturday..Sunday window (or today if it's already the weekend). */
function inThisWeekend(day: string) {
  const d = daysFromToday(day);
  const dow = new Date(istDay(new Date()) + "T12:00:00Z").getUTCDay(); // 0 Sun .. 6 Sat
  const toSat = dow === 0 ? -1 : 6 - dow;
  const start = Math.max(0, dow === 5 ? 0 : toSat); // Friday evening counts
  return d >= start && d <= toSat + 1;
}

function readUrl(): Filters {
  if (typeof window === "undefined") return EMPTY;
  const p = new URLSearchParams(window.location.search);
  const list = (k: string) => (p.get(k) ? p.get(k)!.split(",") : []);
  const when = (p.get("when") as When) || "all";
  return {
    q: p.get("q") ?? "",
    when: WHEN.some(([v]) => v === when) ? when : "all",
    styles: list("style"),
    levels: list("level"),
    studio: p.get("studio") ?? "",
    choreo: p.get("choreo") ?? "",
  };
}

export function WorkshopBrowser({ workshops, studios, lockStudio }: { workshops: Workshop[]; studios: Studio[]; lockStudio?: string }) {
  const [f, setF] = useState<Filters>(EMPTY);
  useEffect(() => setF(readUrl()), []);
  useEffect(() => {
    const p = new URLSearchParams();
    if (f.q) p.set("q", f.q);
    if (f.when !== "all") p.set("when", f.when);
    if (f.styles.length) p.set("style", f.styles.join(","));
    if (f.levels.length) p.set("level", f.levels.join(","));
    if (f.studio && !lockStudio) p.set("studio", f.studio);
    if (f.choreo) p.set("choreo", f.choreo);
    const qs = p.toString();
    window.history.replaceState(null, "", qs ? `?${qs}` : window.location.pathname);
  }, [f, lockStudio]);

  const styles = useMemo(() => [...new Set(workshops.map((w) => w.style))].sort(), [workshops]);
  const choreos = useMemo(() => [...new Set(workshops.map((w) => w.choreographer_name))].sort(), [workshops]);
  const toggle = (key: "styles" | "levels", v: string) =>
    setF((s) => ({ ...s, [key]: s[key].includes(v) ? s[key].filter((x) => x !== v) : [...s[key], v] }));

  const list = workshops.filter((w) => {
    const day = istDay(w.starts_at);
    const d = daysFromToday(day);
    if (f.when === "weekend" && !inThisWeekend(day)) return false;
    if (f.when === "week" && d > 7) return false;
    if (f.when === "month" && d > 30) return false;
    if (f.styles.length && !f.styles.includes(w.style)) return false;
    if (f.levels.length && !f.levels.includes(w.level)) return false;
    if (f.studio && w.studio.slug !== f.studio) return false;
    if (f.choreo && w.choreographer_name !== f.choreo) return false;
    if (f.q) {
      const hay = `${w.title} ${w.choreographer_name} ${w.style} ${w.studio.name} ${w.level}`.toLowerCase();
      if (!f.q.toLowerCase().split(/\s+/).every((t) => hay.includes(t))) return false;
    }
    return true;
  });

  // Group by week (Monday to Sunday, Bengaluru time), then by day.
  const weeks = new Map<string, Map<string, Workshop[]>>();
  for (const w of list) {
    const day = istDay(w.starts_at);
    const wk = weekStart(day);
    const days = weeks.get(wk) ?? new Map<string, Workshop[]>();
    days.set(day, [...(days.get(day) ?? []), w]);
    weeks.set(wk, days);
  }
  const thisWeek = weekStart(istDay(new Date()));
  const trending = workshops.filter((w) => w.trending).sort((a, b) => b.interested - a.interested).slice(0, 5);
  const filtersOn = f.q || f.when !== "all" || f.styles.length || f.levels.length || f.studio || f.choreo;

  return (
    <div className="layout">
      <aside className="filters" aria-label="Filters">
        <div className="fgroup">
          <label className="flabel" htmlFor="q">Search</label>
          <input id="q" type="search" placeholder="Choreographer, style, studio…" value={f.q} onChange={(e) => setF({ ...f, q: e.target.value })} />
        </div>
        <div className="fgroup">
          <span className="flabel">When</span>
          <div className="chips">
            {WHEN.map(([v, label]) => (
              <button key={v} type="button" className="chip" aria-pressed={f.when === v} onClick={() => setF({ ...f, when: v })}>{label}</button>
            ))}
          </div>
        </div>
        <div className="fgroup">
          <span className="flabel">Style</span>
          <div className="chips">
            {styles.map((s) => (
              <button key={s} type="button" className="chip" aria-pressed={f.styles.includes(s)} onClick={() => toggle("styles", s)}>{s}</button>
            ))}
          </div>
        </div>
        {!lockStudio && (
          <div className="fgroup">
            <label className="flabel" htmlFor="studio">Studio</label>
            <select id="studio" value={f.studio} onChange={(e) => setF({ ...f, studio: e.target.value })}>
              <option value="">All studios</option>
              {studios.map((s) => <option key={s.slug} value={s.slug}>{s.name}</option>)}
            </select>
          </div>
        )}
        <div className="fgroup">
          <label className="flabel" htmlFor="choreo">Choreographer</label>
          <select id="choreo" value={f.choreo} onChange={(e) => setF({ ...f, choreo: e.target.value })}>
            <option value="">All choreographers</option>
            {choreos.map((c) => <option key={c}>{c}</option>)}
          </select>
        </div>
        <div className="fgroup">
          <span className="flabel">Level</span>
          <div className="chips">
            {LEVELS.map((l) => (
              <button key={l} type="button" className="chip" aria-pressed={f.levels.includes(l)} onClick={() => toggle("levels", l)}>{l}</button>
            ))}
          </div>
        </div>
        <button type="button" className="linkbtn" onClick={() => setF(EMPTY)}>Clear all filters</button>
      </aside>

      <main>
        <p className="count" aria-live="polite">{list.length} workshop{list.length === 1 ? "" : "s"} coming up</p>
        {list.length === 0 && <div className="empty">No workshops match these filters. Try a wider date range or clear a filter.</div>}
        {!filtersOn && trending.length > 0 && (
          <section className="trending" aria-label="Trending">
            <h2>Trending now</h2>
            <ol>
              {trending.map((w) => (
                <li key={w.id}><b>{w.choreographer_name}</b> at {w.studio.name} <span>· {fmtDay(istDay(w.starts_at))} · {w.interested} interested</span></li>
              ))}
            </ol>
          </section>
        )}
        {[...weeks.entries()].map(([wk, days]) => {
          const all = [...days.values()].flat();
          const artists = [...new Set(all.map((w) => w.choreographer_name))];
          const studioNames = [...new Set(all.map((w) => w.studio.name))];
          const diff = Math.round((Date.parse(wk) - Date.parse(thisWeek)) / (7 * 86_400_000));
          const label = diff === 0 ? "This week" : diff === 1 ? "Next week" : `Week of ${fmtShort(wk)}`;
          return (
            <section className="week" key={wk}>
              <h2 className="weekhead">{label} <small>{fmtShort(wk)} – {fmtShort(addDays(wk, 6))}</small></h2>
              <p className="weeksum">
                {all.length} workshop{all.length === 1 ? "" : "s"} · {artists.length} artist{artists.length === 1 ? "" : "s"}: {artists.join(", ")} · at {studioNames.join(", ")}
              </p>
              {[...days.entries()].map(([day, ws]) => {
                const d = daysFromToday(day);
                const rel = d === 0 ? "Today" : d === 1 ? "Tomorrow" : "";
                return (
                  <div className="day" key={day}>
                    <h3 className="dayhead">{fmtDay(day)} <small>{rel}</small></h3>
                    <div className="cards">{ws.map((w) => <WorkshopCard key={w.id} w={w} />)}</div>
                  </div>
                );
              })}
            </section>
          );
        })}
      </main>
    </div>
  );
}
