// Studio search and distance for /studios, the Workshops page and GET /api/v1/studios?q=. Safe to import anywhere.

type Searchable = { name: string; area?: string | null; address?: string | null };

/** Every word of the search appears in the studio's name, area or address (any case). */
export function matchesStudio(s: Searchable, q: string): boolean {
  const words = q.toLowerCase().split(/\s+/).filter(Boolean);
  if (!words.length) return true;
  const hay = `${s.name} ${s.area ?? ""} ${s.address ?? ""}`.toLowerCase();
  return words.every((w) => hay.includes(w));
}

/** A to Z by name, ignoring case. */
export const byName = <T extends { name: string }>(a: T, b: T) => a.name.localeCompare(b.name, "en", { sensitivity: "base" });

/** Distance in km between two points on Earth (haversine). */
export function distanceKm(a: { lat: number; lng: number }, b: { lat: number; lng: number }): number {
  const rad = (d: number) => (d * Math.PI) / 180;
  const dLat = rad(b.lat - a.lat), dLng = rad(b.lng - a.lng);
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(rad(a.lat)) * Math.cos(rad(b.lat)) * Math.sin(dLng / 2) ** 2;
  return 2 * 6371 * Math.asin(Math.min(1, Math.sqrt(h)));
}

/** "350 m away", "1.2 km away", "14 km away". */
export function distanceLabel(km: number): string {
  if (km < 1) return `${Math.max(50, Math.round((km * 1000) / 50) * 50)} m away`;
  return `${km < 10 ? km.toFixed(1) : Math.round(km)} km away`;
}

/** Studios with a map pin, nearest first, each with its distance from `from`. */
export function nearest<T extends { lat: number | null; lng: number | null }>(list: T[], from: { lat: number; lng: number }): (T & { km: number })[] {
  return list
    .filter((s) => s.lat != null && s.lng != null)
    .map((s) => ({ ...s, km: distanceKm(from, { lat: s.lat!, lng: s.lng! }) }))
    .sort((a, b) => a.km - b.km);
}
