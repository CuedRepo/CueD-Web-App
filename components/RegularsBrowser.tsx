"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { WEEKDAYS, toMinutes } from "@/lib/venues";
import { AGE_GROUPS, type AgeGroup } from "@/lib/regulars";
import { SearchIcon } from "./Icons";

/** What the filters need of each class; the page sends only this, not prices or teachers. */
export type BrowserClass = { style: string; age_group: AgeGroup; teacher: string | null; slots: { weekday: number; starts: string }[] };
export type BrowserStudio = { slug: string; name: string; area: string | null; classes: BrowserClass[] };

const TIMES = { morning: "Morning", evening: "Evening", weekend: "Weekend" } as const;
type Time = keyof typeof TIMES;

/** Morning = starts before noon; evening = noon onwards; weekend = any Saturday or Sunday time. */
function inTime(s: { weekday: number; starts: string }, t: Time) {
  if (t === "weekend") return s.weekday >= 5;
  const m = toMinutes(s.starts) ?? 0;
  return t === "morning" ? m < 720 : m >= 720;
}

/**
 * Regulars: studios that run weekly classes, as name-only cards. The filters keep the studios with at least one class
 * that matches all of them; details and joining are on each studio's page.
 */
export function RegularsBrowser({ studios }: { studios: BrowserStudio[] }) {
  const [q, setQ] = useState("");
  const [style, setStyle] = useState<string | null>(null);
  const [day, setDay] = useState<number | null>(null);
  const [time, setTime] = useState<Time | null>(null);
  const [age, setAge] = useState<AgeGroup | null>(null);

  const styles = useMemo(() => {
    const n = new Map<string, number>();
    for (const s of studios) for (const c of s.classes) n.set(c.style, (n.get(c.style) ?? 0) + 1);
    return [...n.entries()].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0])).map(([k]) => k);
  }, [studios]);
  const ages = useMemo(() => (Object.keys(AGE_GROUPS) as AgeGroup[]).filter((a) => studios.some((s) => s.classes.some((c) => c.age_group === a))), [studios]);

  const needle = q.trim().toLowerCase();
  const shown = studios.filter((s) => {
    const hit = s.classes.filter((c) =>
      (!style || c.style === style) && (!age || c.age_group === age || c.age_group === "all") &&
      c.slots.some((sl) => (day === null || sl.weekday === day) && (!time || inTime(sl, time))));
    if (!hit.length) return false;
    if (!needle) return true;
    return [s.name, s.area ?? "", ...hit.map((c) => `${c.style} ${c.teacher ?? ""}`)].join(" ").toLowerCase().includes(needle);
  });
  const any = !!(style || day !== null || time || age || needle);
  const clear = () => { setStyle(null); setDay(null); setTime(null); setAge(null); setQ(""); };
  const toggle = <T,>(v: T, cur: T | null, set: (x: T | null) => void) => () => set(cur === v ? null : v);

  return (
    <>
      <section className="stage">
        <div className="wrap hero">
          <h1>Regular <span>classes</span></h1>
          <p className="meta-line" style={{ maxWidth: "60ch" }}>Weekly batches at studios across Bengaluru. Try a class, then join. You pay the studio directly by UPI or bank transfer.</p>
          <div className="searchrow">
            <form className="search" role="search" onSubmit={(e) => e.preventDefault()}>
              <input type="search" enterKeyHint="search" aria-label="Search studios, styles or teachers" placeholder="Search a studio, style or teacher" value={q} onChange={(e) => setQ(e.target.value)} />
              {q && <button type="button" className="clear" aria-label="Clear search" onClick={() => setQ("")}>×</button>}
              <button type="submit" className="go" aria-label="Search"><SearchIcon /></button>
            </form>
          </div>
        </div>
      </section>
      <div className="filterbar">
        <div className="wrap fb" role="group" aria-label="Style">
          {styles.map((s) => <button key={s} type="button" className="chip" aria-pressed={style === s} onClick={toggle(s, style, setStyle)}>{s}</button>)}
        </div>
        <div className="wrap fb" role="group" aria-label="Day, time and age">
          {WEEKDAYS.map((d, i) => <button key={d} type="button" className="chip" aria-pressed={day === i} onClick={toggle(i, day, setDay)}>{d}</button>)}
          <span className="sep" aria-hidden="true" />
          {(Object.keys(TIMES) as Time[]).map((t) => <button key={t} type="button" className="chip" aria-pressed={time === t} onClick={toggle(t, time, setTime)}>{TIMES[t]}</button>)}
          {ages.length > 1 && <span className="sep" aria-hidden="true" />}
          {ages.length > 1 && ages.map((a) => <button key={a} type="button" className="chip" aria-pressed={age === a} onClick={toggle(a, age, setAge)}>{AGE_GROUPS[a]}</button>)}
          {any && <button type="button" className="clear" onClick={clear}>Clear</button>}
        </div>
      </div>
      <main className="wrap">
        <div className="sechead" style={{ marginTop: 24 }}><h2>Studios</h2><span aria-live="polite">{shown.length} {shown.length === 1 ? "studio" : "studios"}</span></div>
        {studios.length === 0 && <p className="fine">No studio has listed regular classes yet. Check back soon.</p>}
        {studios.length > 0 && shown.length === 0 && (
          <div className="panel center"><p className="fine">No regular classes match these filters.</p><button type="button" className="btn ghost" onClick={clear}>Clear filters</button></div>
        )}
        <ul className="regstudios">
          {shown.map((s) => (
            <li key={s.slug}><Link href={`/regulars/${s.slug}`} className="regstudio"><b>{s.name}</b><span aria-hidden="true">→</span></Link></li>
          ))}
        </ul>
      </main>
    </>
  );
}
