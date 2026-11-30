"use client";

import { useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import type { Studio } from "@/lib/types";
import { gradient, initials } from "@/lib/styles";
import { directions } from "@/lib/maps";
import { whatsappUrl } from "@/lib/studio-profile";
import { byName, distanceLabel, matchesStudio, nearest } from "@/lib/studio-search";
import { StudioMap } from "./StudioMap";
import { ChatIcon, SearchIcon } from "./Icons";

export type FinderStudio = Studio & { upcoming: number };

/** Compact "Studio" picker: choosing one goes straight to that studio's page, where its workshops can be booked. */
export function StudioSelect({ studios, id, dark }: { studios: Pick<Studio, "slug" | "name">[]; id: string; dark?: boolean }) {
  const router = useRouter();
  return (
    <label className={dark ? "studiopick dark" : "studiopick"}>
      <span className="sr-only">Go to a studio</span>
      <select id={id} defaultValue="" onChange={(e) => { if (e.target.value) router.push(`/studios/${e.target.value}`); }}>
        <option value="" disabled>Studio</option>
        {[...studios].sort(byName).map((s) => <option key={s.slug} value={s.slug}>{s.name}</option>)}
      </select>
    </label>
  );
}

function StudioCard({ s, distance }: { s: FinderStudio; distance?: string }) {
  const wa = whatsappUrl(s);
  return (
    <div className="scard linkcard">
      <span className="mono" style={{ background: gradient(s.name) }}>{initials(s.name)}</span>
      <span>
        <Link href={`/studios/${s.slug}`} className="cardlink"><b>{s.name}</b></Link>
        <span>{distance ? <em className="dist">{distance}</em> : null}{s.area ?? "Location coming soon"}{s.google_rating ? ` · ★ ${Number(s.google_rating).toFixed(1)}` : ""} · {s.upcoming} upcoming</span>
        <small className="row">
          <a href={directions(s)} target="_blank" rel="noopener noreferrer">Directions ↗</a>
          {wa && <a href={wa} target="_blank" rel="noopener noreferrer" className="walink" aria-label={`WhatsApp ${s.name}`}><ChatIcon size={15} /> WhatsApp</a>}
        </small>
      </span>
    </div>
  );
}

type Near = { state: "idle" | "asking" | "off" } | { state: "on"; lat: number; lng: number };

/**
 * /studios: search and a Studio picker up top, then every studio A to Z, the map, and "Studios near you" last.
 * Location is only asked for when the button is tapped, and distances are worked out here in the browser.
 */
export function StudioFinder({ studios }: { studios: FinderStudio[] }) {
  const [q, setQ] = useState("");
  const [near, setNear] = useState<Near>({ state: "idle" });
  const nearRef = useRef<HTMLElement>(null);
  const list = studios.filter((s) => matchesStudio(s, q)).sort(byName);

  function findMe() {
    if (!("geolocation" in navigator)) { setNear({ state: "off" }); return; }
    setNear({ state: "asking" });
    navigator.geolocation.getCurrentPosition(
      (p) => {
        setNear({ state: "on", lat: p.coords.latitude, lng: p.coords.longitude });
        requestAnimationFrame(() => nearRef.current?.scrollIntoView({ behavior: "smooth", block: "start" }));
      },
      () => setNear({ state: "off" }),
      { enableHighAccuracy: false, timeout: 15000, maximumAge: 300000 },
    );
  }
  const close = near.state === "on" ? nearest(list, near) : [];

  return (
    <>
      <section className="stage">
        <div className="wrap hero">
          <h1>Find your <span>studio</span></h1>
          <div className="searchrow">
            <form className="search" role="search" onSubmit={(e) => { e.preventDefault(); (document.getElementById("sq") as HTMLInputElement | null)?.blur(); document.getElementById("all-studios")?.scrollIntoView({ behavior: "smooth" }); }}>
              <SearchIcon />
              <input id="sq" type="search" enterKeyHint="search" aria-label="Search studios by name, area or address" placeholder="Search studios, areas, addresses" value={q} onChange={(e) => setQ(e.target.value)} />
              {q && <button type="button" className="clear" aria-label="Clear search" onClick={() => setQ("")}>×</button>}
              <button type="submit" className="go">Search</button>
            </form>
            <StudioSelect studios={studios} id="studio-pick" dark />
          </div>
          <div className="stats" aria-live="polite">
            <div><b>{list.length}</b>studio{list.length === 1 ? "" : "s"}{q ? " found" : ""}</div>
            <div><b>{list.reduce((n, s) => n + s.upcoming, 0)}</b>upcoming workshops</div>
          </div>
        </div>
      </section>
      <main className="wrap">
        <section className="sect" id="all-studios" aria-labelledby="all-h">
          <div className="sechead"><h2 id="all-h">All studios</h2><span>A to Z</span></div>
          {list.length === 0
            ? <div className="empty">No studio matches &ldquo;{q}&rdquo;. Try an area like Koramangala or Indiranagar.</div>
            : <div className="sgrid">{list.map((s) => <StudioCard key={s.slug} s={s} />)}</div>}
        </section>
        {list.some((s) => s.lat != null) && (
          <section className="sect" aria-label="Map">
            <StudioMap studios={list} height={420} />
          </section>
        )}
        <section className="sect" id="near-you" ref={nearRef} aria-labelledby="near-h">
          <div className="sechead"><h2 id="near-h">Studios near you</h2>{near.state === "on" && <span>nearest first</span>}</div>
          {near.state !== "on" && (
            <div className="panel nearbox">
              <p className="fine">See which studios are closest. Your location stays on your phone: we only use it to work out distances here.</p>
              <button type="button" className="btn" onClick={findMe} disabled={near.state === "asking"}>{near.state === "asking" ? "Finding you…" : "Show studios near me"}</button>
              {near.state === "off" && <p className="err" role="alert">Location is off. Turn it on to see studios near you.</p>}
            </div>
          )}
          {near.state === "on" && (close.length
            ? <div className="sgrid">{close.map((s) => <StudioCard key={s.slug} s={s} distance={distanceLabel(s.km)} />)}</div>
            : <div className="empty">None of these studios has a map pin yet.</div>)}
        </section>
      </main>
    </>
  );
}
