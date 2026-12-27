"use client";

import { Fragment, useEffect, useRef, useState } from "react";
import type { Studio, Workshop } from "@/lib/types";
import { addDays, daysFromToday, fmtDay, fmtShort, istDay, weekStart } from "@/lib/format";
import { videoFirst } from "@/lib/card-order";
import { weekRows } from "@/lib/day-rails";
import { allArtists, artistNames } from "@/lib/collab";
import { gradient } from "@/lib/styles";
import { WorkshopCard } from "./WorkshopCard";
import { SearchIcon } from "./Icons";
import { cardFocus, cardImage } from "@/lib/studio-profile";
import { NEAR_KM, liveNow, nearYou, topTrending } from "@/lib/home-rows";
import { distanceLabel } from "@/lib/studio-search";

const WHEN = [
  ["all", "Any day"],
  ["weekend", "Weekend"],
  ["week", "7 days"],
  ["month", "30 days"],
] as const;
type When = (typeof WHEN)[number][0];
type Filters = { q: string; when: When; studio: string; choreo: string };
const EMPTY: Filters = { q: "", when: "all", studio: "", choreo: "" };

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
    studio: p.get("studio") ?? "",
    choreo: p.get("artist") ?? "",
  };
}

/** `art` is decorative artwork for the hero (the home page collage). `cover` is an already-checked https image URL (see safeUrl in lib/studio-profile.ts) shown behind the hero. */
export function WorkshopBrowser({ workshops, studios, lockStudio, hero, top, cover, art }: { workshops: Workshop[]; studios: Studio[]; lockStudio?: string; hero?: React.ReactNode; top?: React.ReactNode; cover?: string | null; art?: React.ReactNode }) {
  const [f, setF] = useState<Filters>(EMPTY);
  // Where the current filter came from, for the chip above the results ("Trending: Meera K.").
  const [via, setVia] = useState<"trending" | null>(null);
  useEffect(() => setF(readUrl()), []);
  const clearAll = () => { setF(EMPTY); setVia(null); };
  /** Enter or the Search button: close the keyboard and bring the results into view. */
  const showResults = () => {
    (document.getElementById("q") as HTMLInputElement | null)?.blur();
    requestAnimationFrame(() => document.getElementById("results")?.scrollIntoView({ behavior: "smooth", block: "start" }));
  };
  useEffect(() => {
    const p = new URLSearchParams();
    if (f.q) p.set("q", f.q);
    if (f.when !== "all") p.set("when", f.when);
    if (f.studio && !lockStudio) p.set("studio", f.studio);
    if (f.choreo) p.set("artist", f.choreo);
    const qs = p.toString();
    window.history.replaceState(null, "", qs ? `?${qs}` : window.location.pathname);
  }, [f, lockStudio]);

  // Tapping the logo or "Workshops" while already here clears the search (the page doesn't remount).
  useEffect(() => {
    const onClick = (e: MouseEvent) => {
      const a = (e.target as HTMLElement | null)?.closest?.("a");
      if (!a || a.target === "_blank") return;
      const u = new URL(a.href, window.location.href);
      if (u.origin === window.location.origin && u.pathname === window.location.pathname && !u.search) { setF(EMPTY); setVia(null); }
    };
    document.addEventListener("click", onClick);
    return () => document.removeEventListener("click", onClick);
  }, []);
  // Hearts tapped on cards update the Trending row too.
  const [liveCounts, setLiveCounts] = useState<Record<string, number>>({});
  useEffect(() => {
    const on = (e: Event) => { const { id, count } = (e as CustomEvent<{ id: string; count: number }>).detail; setLiveCounts((m) => ({ ...m, [id]: count })); };
    window.addEventListener("cued:interest", on);
    return () => window.removeEventListener("cued:interest", on);
  }, []);

  // The clock for Live now and Trending: null until mounted (so the server's HTML and the first render match), then
  // ticks every minute so a class joins Live now when it starts and leaves when it ends.
  const [now, setNow] = useState<number | null>(null);
  useEffect(() => {
    setNow(Date.now());
    const t = window.setInterval(() => setNow(Date.now()), 60_000);
    return () => window.clearInterval(t);
  }, []);
  // Near you: the dancer's location, asked for only when they tap the button.
  const [near, setNear] = useState<{ state: "idle" | "asking" | "off" } | { state: "on"; lat: number; lng: number }>({ state: "idle" });
  const findMe = () => {
    if (!("geolocation" in navigator)) { setNear({ state: "off" }); return; }
    setNear({ state: "asking" });
    navigator.geolocation.getCurrentPosition(
      (p) => setNear({ state: "on", lat: p.coords.latitude, lng: p.coords.longitude }),
      () => setNear({ state: "off" }),
      { enableHighAccuracy: false, timeout: 10_000, maximumAge: 300_000 },
    );
  };

  const filtersOn = Boolean(f.q || f.when !== "all" || f.studio || f.choreo);

  const list = workshops.filter((w) => {
    const day = istDay(w.starts_at);
    const d = daysFromToday(day);
    if (f.when === "weekend" && !inThisWeekend(day)) return false;
    if (f.when === "week" && d > 7) return false;
    if (f.when === "month" && d > 30) return false;
    if (f.studio && w.studio.slug !== f.studio) return false;
    if (f.choreo && !allArtists(w).includes(f.choreo)) return false;
    if (f.q) {
      const hay = `${w.title} ${allArtists(w).join(" ")} ${w.studio.name} ${w.studio.area ?? ""} ${w.song ?? ""}`.toLowerCase();
      if (!f.q.toLowerCase().split(/\s+/).every((t) => hay.includes(t))) return false;
    }
    return true;
  });

  const weeks = new Map<string, Workshop[]>();
  for (const w of list) {
    const k = weekStart(istDay(w.starts_at));
    weeks.set(k, [...(weeks.get(k) ?? []), w]);
  }
  const today = istDay(new Date());
  const thisWeek = weekStart(today);
  // In each row, workshops with a video come first, then the rest, each soonest first; classes that are over go last
  // (lib/card-order.ts). A class that is over leaves the Trending row once it has ended.
  // Trending: the top 5 by bookings, then hearts (lib/home-rows.ts). Before mount, the server's clock via booking_state.
  const clock = now ?? Date.now();
  const notOver = now === null ? workshops.filter((w) => w.booking_state !== "over" && w.booking_state !== "removed") : workshops;
  const trending = topTrending(notOver.map((w) => ({ ...w, interested: liveCounts[w.id] ?? w.interested })), clock);
  const live = now === null ? workshops.filter((w) => w.booking_state === "on_now") : liveNow(workshops, now);
  const nearby = near.state === "on" ? nearYou(workshops, studios, near, clock) : null;
  // The stats row describes what's on screen: everything, or just the search results.
  const shown = filtersOn ? list : workshops;
  const artists = [...new Set(shown.flatMap(allArtists))];
  const studioCount = new Set(shown.map((w) => w.studio.slug)).size;
  const hasThisWeek = !lockStudio && weeks.has(thisWeek);

  const trendingRow = !filtersOn && trending.length > 0 && (
    <section className="sect" aria-label="Trending">
      <div className="sechead"><h2>Trending now</h2></div>
      <div className="trend">
        {trending.map((w, i) => {
          const hearts = w.interested;
          const fill = w.capacity ? Math.round((w.seats_filled / w.capacity) * 100) : 0;
          const heat = w.seats_filled > 0 ? `${w.seats_filled} booked` : hearts > 0 || !fill ? `♥ ${hearts}` : `${fill}% full`;
          // The studio's poster when there is one (same as on the workshop card), else the drawn gradient.
          const poster = cardImage(w);
          return (
          <button key={w.id} type="button" className={poster ? "tcard hasimg" : "tcard"} style={poster ? undefined : { background: gradient(w.choreographer_name) }}
            onClick={() => { setF({ ...EMPTY, q: w.choreographer_name }); setVia("trending"); showResults(); }}>
            {/* eslint-disable-next-line @next/next/no-img-element -- studio-uploaded poster, same as the workshop card */}
            {poster && <img className="timg" src={poster} alt="" loading="lazy" decoding="async" style={{ objectPosition: cardFocus(w) }} />}
            <span className="heat">{heat}</span>
            <span className="rank">{i + 1}</span>
            <span><b>{artistNames(w)}</b><small>{w.studio.name} · {fmtDay(istDay(w.starts_at))}</small></span>
          </button>
          );
        })}
      </div>
    </section>
  );

  // Studio tags at the top of home (AD, 27 Dec): tap one to see only that studio's workshops, tap again (or All) to
  // clear. Only studios with something still to come, most workshops first.
  const studioTags = (() => {
    const by = new Map<string, { slug: string; name: string; n: number }>();
    for (const w of notOver) {
      const t = by.get(w.studio.slug) ?? { slug: w.studio.slug, name: w.studio.name, n: 0 };
      t.n++;
      by.set(w.studio.slug, t);
    }
    return [...by.values()].sort((a, b) => b.n - a.n || a.name.localeCompare(b.name));
  })();
  const pickStudio = (slug: string) => {
    setVia(null);
    setF({ ...f, studio: f.studio === slug ? "" : slug });
  };
  const studioRow = !lockStudio && studioTags.length > 1 && (
    <nav className="studiotags" aria-label="Filter by studio">
      <button type="button" className={f.studio ? "studiotag" : "studiotag on"} aria-pressed={!f.studio} onClick={() => setF({ ...f, studio: "" })}>All</button>
      {studioTags.map((t) => (
        <button key={t.slug} type="button" className={f.studio === t.slug ? "studiotag on" : "studiotag"} aria-pressed={f.studio === t.slug} onClick={() => pickStudio(t.slug)}>
          {t.name}<small>{t.n}</small>
        </button>
      ))}
    </nav>
  );
  const studioName = f.studio ? studioTags.find((t) => t.slug === f.studio)?.name ?? studios.find((s) => s.slug === f.studio)?.name ?? f.studio : "";

  const liveRow = !lockStudio && !filtersOn && live.length > 0 && (
    <section className="week liverow" aria-label="Live now">
      <div className="weekhead">
        <h2><span className="livedot" aria-hidden="true" />Live now</h2>
        <span className="range">{live.length} workshop{live.length === 1 ? "" : "s"} happening right now</span>
      </div>
      <CardRail label="Live now">{live.map((w) => <WorkshopCard key={w.id} w={w} />)}</CardRail>
    </section>
  );

  const nearRow = !lockStudio && !filtersOn && (
    <section className="week nearrow" id="near-you" aria-labelledby="near-h">
      <div className="weekhead">
        <h2 id="near-h">Near you</h2>
        {nearby && nearby.items.length > 0 && (
          <span className="range">{nearby.within ? `Within ${NEAR_KM} km, nearest first` : `Nearest is ${distanceLabel(nearby.items[0].km)}`}</span>
        )}
      </div>
      {nearby && nearby.items.length > 0 ? (
        <CardRail label="Near you">{nearby.items.map((w) => <WorkshopCard key={w.id} w={w} />)}</CardRail>
      ) : (
        <div className="nearask">
          {near.state === "off" ? <p className="fine">Couldn&apos;t get your location. Allow location for this site in your browser, then try again.</p>
            : near.state === "on" ? <p className="fine">No upcoming workshops at studios on the map yet.</p>
            : <p className="fine">See the workshops closest to you. Your location stays on your phone.</p>}
          {near.state !== "on" && (
            <button type="button" className="btn" onClick={findMe} disabled={near.state === "asking"}>{near.state === "asking" ? "Finding you…" : "Show workshops near me"}</button>
          )}
        </div>
      )}
    </section>
  );

  return (
    <>
      <section className={cover ? "stage hascover" : "stage"} style={cover ? { backgroundImage: `linear-gradient(180deg, rgba(8,7,7,.55), rgba(8,7,7,.92)), url("${cover}")` } : undefined}>
        <div className={art ? "wrap hero withart" : "wrap hero"}>
          {hero ?? (
            // Two lines that take turns every 5 s (globals.css, "Hero lines"); stacked in one spot so nothing below moves.
            <h1 className="herorot">
              <span className="hr-line">Find your <span>main character</span> moment</span>
              <span className="hr-line">One platform. <span>Every studio, every workshop.</span></span>
            </h1>
          )}
          <div className="statsrow">
            <div className="stats" aria-live="polite">
              <div><b>{shown.length}</b>workshop{shown.length === 1 ? "" : "s"}{filtersOn ? " found" : ""}</div>
              <div><b>{artists.length}</b>artist{artists.length === 1 ? "" : "s"}</div>
              {!lockStudio && <div><b>{filtersOn ? studioCount : studios.length}</b>studio{(filtersOn ? studioCount : studios.length) === 1 ? "" : "s"}</div>}
            </div>
            {workshops.some((w) => w.is_sample) && <span className="samplepill" title="Studios are real. Workshops, artists, songs and numbers are placeholders.">Sample listings</span>}
          </div>
        </div>
        {art}
      </section>

      <main className="wrap" id="results">
        {top}
        {studioRow}
        {liveRow}
        {/* A studio's page keeps Trending at the top; home shows it under This week (or first, if nothing is on this week). */}
        {(lockStudio || !hasThisWeek) && trendingRow}
        {/* Near you comes after the first week of workshops, so classes are the first thing on the page. */}
        {!hasThisWeek && weeks.size === 0 && nearRow}
        {filtersOn && (
          <div className="filterbar" role="status">
            <span className="filterchip">
              {via === "trending" ? "Trending: " : f.q || f.choreo ? "Search: " : "Studio: "}<b>{f.q || f.choreo || studioName || "filtered"}</b>{f.studio && (f.q || f.choreo) ? <> at <b>{studioName}</b></> : null}
              <button type="button" onClick={() => { clearAll(); window.scrollTo({ top: 0, behavior: "smooth" }); }} aria-label="Clear filter and show all workshops">×</button>
            </span>
            <span className="fine">{list.length} workshop{list.length === 1 ? "" : "s"}</span>
          </div>
        )}
        {list.length === 0 && <div className="empty">Nothing matches yet. Try another song, artist or studio.</div>}
        {lockStudio && list.length > 0 && (
          // A studio's own page: every upcoming workshop in one sideways carousel, videos first.
          <section className="week">
            <div className="weekhead">
              <h2>Upcoming workshops</h2>
              <span className="range">{list.length} workshop{list.length === 1 ? "" : "s"}</span>
            </div>
            <CardRail label="Upcoming">{videoFirst(list).map((w) => <WorkshopCard key={w.id} w={w} />)}</CardRail>
          </section>
        )}
        {!lockStudio && [...weeks.entries()].map(([wk, ws], i) => {
          const diff = Math.round((Date.parse(wk) - Date.parse(thisWeek)) / (7 * 86_400_000));
          const range = `${fmtShort(wk)} – ${fmtShort(addDays(wk, 6))}`;
          // Later weeks are titled by their dates, so the range isn't repeated beside them.
          const label = diff === 0 ? "This week" : diff === 1 ? "Next week" : range;
          return (
            <Fragment key={wk}>
            <section className="week">
              <div className="weekhead">
                <h2>{label}</h2>
                {diff <= 1 && <span className="range">{range}</span>}
              </div>
              {diff === 0 ? (
                // This week: Mon – Fri together, then Saturday, then Sunday, so the weekend's busy days get their own rows.
                // The dates are the row's title; the day names go in the small line beside them.
                weekRows(ws, today).map((row) => {
                  const dates = dateSpan(row.first, row.last);
                  const n = row.items.length;
                  return (
                    <div className="dayrail" key={row.part}>
                      <div className="dayhead">
                        <h3>{dates}</h3>
                        <span className="range">{row.today && row.part !== "weekdays" ? "Today · " : ""}{row.title} · {n} workshop{n === 1 ? "" : "s"}</span>
                      </div>
                      <CardRail label={`${row.title}, ${dates}`}>{videoFirst(row.items).map((w) => <WorkshopCard key={w.id} w={w} />)}</CardRail>
                    </div>
                  );
                })
              ) : (
                <CardRail label={label}>{videoFirst(ws).map((w) => <WorkshopCard key={w.id} w={w} />)}</CardRail>
              )}
            </section>
            {diff === 0 && trendingRow}
            {(diff === 0 || (!hasThisWeek && i === 0)) && nearRow}
            </Fragment>
          );
        })}
      </main>

      {/* Search floats at the bottom of the screen (globals.css, "Search dock"). */}
      <div className="searchdock">
        <form className="search" role="search" onSubmit={(e) => { e.preventDefault(); showResults(); }}>
          <input id="q" type="search" enterKeyHint="search" aria-label="Search songs, artists, studios" placeholder="Search songs, artists, studios" value={f.q} onChange={(e) => { setF({ ...f, q: e.target.value }); setVia(null); }} />
          {filtersOn && <button type="button" className="clear" aria-label="Clear search" onClick={clearAll}>×</button>}
          <button type="submit" className="go" aria-label="Search"><SearchIcon /></button>
        </form>
      </div>
    </>
  );
}

/** A This week row's dates: "20 Dec", "14 – 18 Dec", or "29 Dec – 2 Jan" across a month end. */
function dateSpan(first: string, last: string) {
  if (first === last) return fmtShort(first);
  return first.slice(0, 7) === last.slice(0, 7) ? `${Number(first.slice(8))} – ${fmtShort(last)}` : `${fmtShort(first)} – ${fmtShort(last)}`;
}

/** A row of workshop cards as a sideways carousel (each week on home, all upcoming on a studio's page): swipe on phones, arrows on bigger screens. */
function CardRail({ label, children }: { label: string; children: React.ReactNode }) {
  const ref = useRef<HTMLDivElement>(null);
  const [edge, setEdge] = useState({ start: true, end: true });
  const update = () => {
    const el = ref.current;
    if (el) setEdge({ start: el.scrollLeft < 8, end: el.scrollLeft + el.clientWidth > el.scrollWidth - 8 });
  };
  useEffect(() => {
    update();
    window.addEventListener("resize", update);
    return () => window.removeEventListener("resize", update);
  }, []);
  const go = (dir: number) => { const el = ref.current; el?.scrollBy({ left: dir * el.clientWidth * 0.85, behavior: "smooth" }); };
  return (
    <div className="rail">
      <div ref={ref} className="cards carousel" role="region" aria-label={`${label}: workshops`} tabIndex={0} onScroll={update}>{children}</div>
      {!(edge.start && edge.end) && (
        <>
          <button type="button" className="railbtn prev" aria-label="Previous workshops" disabled={edge.start} onClick={() => go(-1)}>←</button>
          <button type="button" className="railbtn next" aria-label="More workshops" disabled={edge.end} onClick={() => go(1)}>→</button>
        </>
      )}
    </div>
  );
}
