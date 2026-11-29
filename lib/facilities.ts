// The fixed list of studio facilities. Studios tick these; anything not on this list is ignored.

export const FACILITIES = [
  { key: "ac", label: "Air conditioning", icon: "❄️" },
  { key: "changing_room", label: "Changing room", icon: "🚪" },
  { key: "showers", label: "Showers", icon: "🚿" },
  { key: "lockers", label: "Lockers", icon: "🔒" },
  { key: "washrooms", label: "Washrooms", icon: "🚻" },
  { key: "mirrors", label: "Mirrors", icon: "🪞" },
  { key: "wooden_floor", label: "Sprung/wooden floor", icon: "🪵" },
  { key: "sound_system", label: "Sound system", icon: "🔊" },
  { key: "parking", label: "Parking", icon: "🅿️" },
  { key: "water", label: "Water", icon: "💧" },
  { key: "waiting_area", label: "Waiting area", icon: "🛋️" },
  { key: "wheelchair", label: "Wheelchair access", icon: "♿" },
] as const;

export type FacilityKey = (typeof FACILITIES)[number]["key"];

const KEYS = new Set<string>(FACILITIES.map((f) => f.key));

/** Keeps only known facility keys, once each, in the list's order. */
export function cleanFacilities(values: unknown): FacilityKey[] {
  const given = new Set((Array.isArray(values) ? values : []).map(String).filter((v) => KEYS.has(v)));
  return FACILITIES.filter((f) => given.has(f.key)).map((f) => f.key);
}
