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

  const byDay = new Map<string, Workshop[]>();
  for (const w of list) {
    const k = istDay(w.starts_at);
    byDay.set(k, [...(byDay.get(k) ?? []), w]);
  }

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
        {[...byDay.entries()].map(([day, ws]) => {
          const d = daysFromToday(day);
          const rel = d === 0 ? "Today" : d === 1 ? "Tomorrow" : d < 7 ? `In ${d} days` : "";
          return (
            <section className="day" key={day}>
              <h2 className="dayhead">{fmtDay(day)} <small>{rel}</small></h2>
              <div className="cards">{ws.map((w) => <WorkshopCard key={w.id} w={w} />)}</div>
            </section>
          );
        })}
      </main>
    </div>
  );
}
