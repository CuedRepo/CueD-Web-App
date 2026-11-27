import { LEVELS, type Level } from "./types";

export type WorkshopInput = {
  title: string;
  choreographer_name: string;
  song: string | null;
  style: string;
  level: Level;
  starts_at: string;
  duration_minutes: number;
  price_inr: number | null;
  capacity: number | null;
  seats_filled: number;
  registration_url: string | null;
  video_url: string | null;
};

const str = (v: unknown) => (typeof v === "string" ? v.trim() : v == null ? "" : String(v).trim());
const url = (v: unknown) => (/^https?:\/\/\S+$/.test(str(v)) ? str(v) : null);
const int = (v: unknown) => (str(v) === "" ? null : Number.isFinite(Number(v)) ? Math.round(Number(v)) : NaN);

/**
 * Validates a workshop from a form or JSON body. Accepts either `starts_at` (ISO) or
 * `date` (YYYY-MM-DD) + `time` (HH:MM, Bengaluru time). `partial` allows updates of only some fields.
 */
export function parseWorkshop(raw: Record<string, unknown>, partial = false): { data: Partial<WorkshopInput> } | { error: string } {
  const out: Partial<WorkshopInput> = {};
  const has = (k: string) => raw[k] !== undefined;
  const need = (k: string) => !partial || has(k);

  for (const k of ["title", "choreographer_name", "style"] as const) {
    if (need(k)) {
      if (!str(raw[k])) return { error: `${k} is required` };
      out[k] = str(raw[k]).slice(0, 160);
    }
  }
  if (has("song")) out.song = str(raw.song).slice(0, 160) || null;
  if (has("level") || !partial) {
    const level = (str(raw.level) || "Open level") as Level;
    if (!LEVELS.includes(level)) return { error: `level must be one of ${LEVELS.join(", ")}` };
    out.level = level;
  }
  if (has("starts_at") || has("date") || !partial) {
    const iso = has("starts_at") ? str(raw.starts_at) : `${str(raw.date)}T${str(raw.time) || "00:00"}:00+05:30`;
    const t = Date.parse(iso);
    if (Number.isNaN(t)) return { error: "starts_at (or date + time) is required" };
    out.starts_at = new Date(t).toISOString();
  }
  if (has("duration_minutes") || !partial) {
    const n = int(raw.duration_minutes) ?? 120;
    if (Number.isNaN(n) || n < 15 || n > 600) return { error: "duration_minutes must be 15–600" };
    out.duration_minutes = n;
  }
  for (const k of ["price_inr", "capacity"] as const) {
    if (has(k)) {
      const n = int(raw[k]);
      if (Number.isNaN(n) || (n != null && n < (k === "capacity" ? 1 : 0))) return { error: `${k} must be a whole number` };
      out[k] = n;
    }
  }
  if (has("seats_filled") || !partial) {
    const n = int(raw.seats_filled) ?? 0;
    if (Number.isNaN(n) || n < 0) return { error: "seats_filled must be 0 or more" };
    out.seats_filled = n;
  }
  if (has("registration_url")) out.registration_url = url(raw.registration_url);
  if (has("video_url")) out.video_url = url(raw.video_url);
  return { data: out };
}
