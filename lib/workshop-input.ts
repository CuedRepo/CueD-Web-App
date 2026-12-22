import { parseInstagramHandle } from "./instagram";
import { isMediaOfKind, isOwnMedia } from "./media";
import { parseVideo, type VideoKind } from "./video";
import { tiersFromForm, type PriceTier } from "./price-tiers";

export type WorkshopInput = {
  title: string;
  choreographer_name: string;
  song: string | null;
  starts_at: string;
  duration_minutes: number;
  price_inr: number | null;
  capacity: number | null;
  seats_filled: number;
  registration_url: string | null;
  video_url: string | null;
  video_kind: VideoKind | null;
  poster_url: string | null;
  artist_instagram: string | null;
  /** Early bird / phase prices (migration 0044). Only set when the form or body had tier fields. */
  price_tiers: PriceTier[] | null;
};

/** Who is saving: uploaded files must sit in this studio's folder of the media bucket (the admin may use any). */
export type SaveContext = {
  studioId?: string | null; admin?: boolean;
  /** API callers (older app builds): a link we can't play is saved as no video, as before, instead of failing. */
  lenientVideo?: boolean;
};

const str = (v: unknown) => (typeof v === "string" ? v.trim() : v == null ? "" : String(v).trim());
const url = (v: unknown) => (/^https?:\/\/\S+$/.test(str(v)) ? str(v) : null);
const int = (v: unknown) => (str(v) === "" ? null : Number.isFinite(Number(v)) ? Math.round(Number(v)) : NaN);

/**
 * Validates a workshop from a form or JSON body. Accepts either `starts_at` (ISO) or
 * `date` (YYYY-MM-DD) + `time` (HH:MM, Bengaluru time). `partial` allows updates of only some fields.
 */
export function parseWorkshop(raw: Record<string, unknown>, partial = false, ctx: SaveContext = {}): { data: Partial<WorkshopInput> } | { error: string } {
  const out: Partial<WorkshopInput> = {};
  const has = (k: string) => raw[k] !== undefined;
  const need = (k: string) => !partial || has(k);

  if (need("choreographer_name")) {
    if (!str(raw.choreographer_name)) return { error: "choreographer_name is required" };
    out.choreographer_name = str(raw.choreographer_name).slice(0, 160);
  }
  if (has("song")) out.song = str(raw.song).slice(0, 160) || null;
  // Title is optional now: listings lead with the song and artist.
  if (has("title") || !partial) {
    out.title = (str(raw.title) || out.song || `Workshop with ${out.choreographer_name ?? "guest artist"}`).slice(0, 160);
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
  const tiers = tiersFromForm(raw);
  if (tiers && "error" in tiers) return { error: tiers.error };
  if (tiers) out.price_tiers = tiers.tiers;
  if (has("seats_filled") || !partial) {
    const n = int(raw.seats_filled) ?? 0;
    if (Number.isNaN(n) || n < 0) return { error: "seats_filled must be 0 or more" };
    out.seats_filled = n;
  }
  if (has("registration_url")) out.registration_url = url(raw.registration_url);
  if (has("video_url")) {
    const v = str(raw.video_url) ? parseVideo(raw.video_url) : null;
    const ownFile = v?.kind !== "file" || (isOwnMedia(v.src, ctx.studioId, ctx.admin) && isMediaOfKind(v.src, "video"));
    if (str(raw.video_url) && (!v || !ownFile) && !ctx.lenientVideo) {
      return { error: v ? "Upload the video again: that file isn't one of your studio's uploads." : "That doesn't look like a YouTube or Instagram link." };
    }
    out.video_url = v && ownFile ? v.src : null;
    out.video_kind = v && ownFile ? v.kind : null;
  }
  if (has("artist_instagram")) {
    const h = parseInstagramHandle(raw.artist_instagram);
    if (h === false) return { error: "That doesn't look like an Instagram handle. Type it like @artist." };
    out.artist_instagram = h;
  }
  if (has("poster_url")) {
    const p = str(raw.poster_url);
    if (p && !(isOwnMedia(p, ctx.studioId, ctx.admin) && isMediaOfKind(p, "poster"))) return { error: "Upload the poster again: that file isn't one of your studio's uploads." };
    out.poster_url = p || null;
  }
  return { data: out };
}
