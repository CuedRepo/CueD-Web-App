// Cleaning a hall from the dashboard form or the API (part B). Pure, so the form, the API and the tests share it.
import { cleanFacilities, type FacilityKey } from "./facilities";
import { isMediaOfKind, isOwnMedia } from "./media";

export type HallInput = {
  name: string;
  capacity_people: number | null;
  size_sqft: number | null;
  floor: string | null;
  facilities: FacilityKey[];
  photo_url: string | null;
  notes: string | null;
  active: boolean;
};

const str = (v: unknown) => (v == null ? "" : String(v).trim());
const whole = (v: unknown) => (str(v) === "" ? null : /^\d+$/.test(str(v)) ? Number(str(v)) : NaN);
const bool = (v: unknown) => v === true || v === "true" || v === "on" || v === "1";

/**
 * Validates a hall. `partial` allows updates of only some fields (the API's PATCH). The photo must be an upload in
 * this studio's own folder (`studioId`); the admin may use any studio's folder.
 */
export function parseHall(raw: Record<string, unknown>, opts: { partial?: boolean; studioId: string; admin?: boolean }): { data: Partial<HallInput> } | { error: string } {
  const out: Partial<HallInput> = {};
  const has = (k: string) => raw[k] !== undefined;
  const need = (k: string) => !opts.partial || has(k);
  if (need("name")) {
    const name = str(raw.name).replace(/\s+/g, " ");
    if (!name) return { error: "Give the hall a name, like Hall A or Big studio." };
    if (name.length > 60) return { error: "Keep the hall name under 60 characters." };
    out.name = name;
  }
  if (has("capacity_people")) {
    const n = whole(raw.capacity_people);
    if (Number.isNaN(n) || (n != null && (n < 1 || n > 500))) return { error: "Capacity is a number of people from 1 to 500." };
    out.capacity_people = n;
  }
  if (has("size_sqft")) {
    const n = whole(raw.size_sqft);
    if (Number.isNaN(n) || (n != null && (n < 1 || n > 100000))) return { error: "Size is a whole number of square feet." };
    out.size_sqft = n;
  }
  if (has("floor")) {
    const f = str(raw.floor);
    if (f.length > 60) return { error: "Keep the floor description under 60 characters." };
    out.floor = f || null;
  }
  if (has("notes")) {
    const n = str(raw.notes);
    if (n.length > 300) return { error: "Keep the notes under 300 characters." };
    out.notes = n || null;
  }
  if (has("facilities")) out.facilities = cleanFacilities(raw.facilities);
  else if (!opts.partial) out.facilities = [];
  if (has("photo_url")) {
    const p = str(raw.photo_url);
    if (p && !(isOwnMedia(p, opts.studioId, opts.admin) && isMediaOfKind(p, "photo"))) return { error: "Upload the hall photo again: that file isn't one of your studio's uploads." };
    out.photo_url = p || null;
  }
  if (has("active")) out.active = bool(raw.active);
  else if (!opts.partial) out.active = true;
  return { data: out };
}

/** A hall_id sent with a workshop: undefined = not sent, null = no hall, false = not an id. */
export function parseHallId(v: unknown): string | null | undefined | false {
  if (v === undefined) return undefined;
  const s = str(v);
  if (!s) return null;
  return /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(s) ? s.toLowerCase() : false;
}

/** Plain words for the database's hall rules (migration 0024). */
export function hallDbError(message: string | undefined): { status: number; code: string; message: string } {
  const m = message ?? "";
  if (m.includes("hall_limit")) return { status: 409, code: "hall_limit", message: "A studio can have up to 10 halls." };
  if (m.includes("hall_photo_url")) return { status: 400, code: "invalid_photo", message: "Upload the hall photo again: that file isn't one of your studio's uploads." };
  if (m.includes("studio_halls_name_key") || m.includes("duplicate key")) return { status: 409, code: "duplicate_name", message: "You already have a hall with that name." };
  if (m.includes("hall_hours_overlap")) return { status: 400, code: "hours_overlap", message: "Two open ranges on the same day overlap." };
  if (m.includes("workshop_hall")) return { status: 400, code: "invalid_hall", message: "That hall isn't one of this studio's halls." };
  return { status: 500, code: "save_failed", message: "Couldn't save that. Try again." };
}
