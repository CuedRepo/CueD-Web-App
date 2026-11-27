"use client";

import { useEffect, useRef } from "react";
import "leaflet/dist/leaflet.css";
import type { Studio } from "@/lib/types";
import { gradFor, initials } from "@/lib/styles";
import { directions } from "@/lib/maps";

const BENGALURU: [number, number] = [12.9716, 77.5946];

/** OpenStreetMap with a pin per studio that has a location. */
export function StudioMap({ studios, height = 360 }: { studios: Studio[]; height?: number }) {
  const el = useRef<HTMLDivElement>(null);
  const pins = studios.filter((s) => s.lat != null && s.lng != null);
  const key = pins.map((s) => s.slug).join(",");

  useEffect(() => {
    let map: import("leaflet").Map | undefined;
    let cancelled = false;
    import("leaflet").then((L) => {
      if (cancelled || !el.current) return;
      map = L.map(el.current, { scrollWheelZoom: false }).setView(pins.length ? [pins[0].lat!, pins[0].lng!] : BENGALURU, pins.length === 1 ? 15 : 12);
      L.tileLayer("https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png", {
        maxZoom: 19,
        attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>',
      }).addTo(map);
      for (const s of pins) {
        const [a, b] = gradFor(s.name);
        const icon = L.divIcon({
          className: "pin",
          html: `<span style="background:linear-gradient(135deg,${a},${b})"><b>${initials(s.name)}</b></span>`,
          iconSize: [38, 38],
          iconAnchor: [19, 38],
        });
        L.marker([s.lat!, s.lng!], { icon, title: s.name })
          .addTo(map)
          .bindPopup(`<b>${s.name}</b><br>${s.address ?? ""}<br><a href="${directions(s)}" target="_blank" rel="noopener">Take me there ↗</a>`);
      }
      if (pins.length > 1) map.fitBounds(L.latLngBounds(pins.map((s) => [s.lat!, s.lng!] as [number, number])).pad(0.4));
    });
    return () => { cancelled = true; map?.remove(); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);

  return <div ref={el} className="map" style={{ height }} role="region" aria-label="Map of studios" />;
}
