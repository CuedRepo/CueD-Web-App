import type { Studio } from "./types";

/** Google Maps directions link for a studio (exact pin if we have one, else a search). */
export const directions = (s: Pick<Studio, "lat" | "lng" | "name" | "address">) =>
  s.lat != null && s.lng != null
    ? `https://www.google.com/maps/dir/?api=1&destination=${s.lat},${s.lng}`
    : `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(`${s.name} ${s.address ?? "Bengaluru"}`)}`;
