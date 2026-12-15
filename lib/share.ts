// Sharing a workshop: its own page (/w/{id}), the words sent with the link, and the preview image's address.
// Pure and safe to import anywhere.
import { artistNames } from "./collab";
import { fmtDay, fmtINR, fmtRange, istDay } from "./format";
import type { Workshop } from "./types";

type Shared = Pick<Workshop, "id" | "choreographer_name" | "collab_name" | "song" | "title" | "starts_at" | "duration_minutes" | "price_inr" | "studio" | "poster_url" | "artist_photo_url" | "poster_focus">;

export const sharePath = (id: string) => `/w/${encodeURIComponent(id)}`;

/** "Artist · Song" (or the title when there's no song). */
export const shareTitle = (w: Shared) => `${artistNames(w)} · ${w.song || w.title}`;

/** "Sat, 19 Dec, 4–6 PM · Vins Dance Co, Koramangala · ₹700" */
export const shareDetails = (w: Shared) =>
  [`${fmtDay(istDay(w.starts_at))}, ${fmtRange(w.starts_at, w.duration_minutes)}`,
    `${w.studio.name}${w.studio.area ? `, ${w.studio.area}` : ""}`,
    w.price_inr == null ? null : fmtINR(w.price_inr)].filter(Boolean).join(" · ");

/** The message sent with the link (the link itself goes separately). */
export const shareText = (w: Shared) => `${shareTitle(w)}\n${shareDetails(w)}`;

/**
 * The preview image. `v` changes when anything drawn on it changes: chat apps keep a preview image by its address,
 * so an edited workshop gets a fresh one.
 */
export function shareImagePath(w: Shared): string {
  let h = 0;
  for (const c of [shareText(w), w.poster_url, w.artist_photo_url, w.poster_focus].join("|")) h = (h * 31 + c.charCodeAt(0)) >>> 0;
  return `${sharePath(w.id)}/card.jpg?v=${h.toString(36)}`;
}

/**
 * The largest crop of an image with the frame's shape, centred like CSS object-position ("50% 30%"), so the preview
 * frames a poster's faces the same way the card does.
 */
export function coverCrop(iw: number, ih: number, fw: number, fh: number, focus = "50% 50%") {
  const scale = Math.min(iw / fw, ih / fh);
  const width = Math.max(1, Math.min(iw, Math.round(fw * scale))), height = Math.max(1, Math.min(ih, Math.round(fh * scale)));
  const [x, y] = focus.split(" ").map((p) => parseFloat(p) / 100);
  return { left: Math.round((iw - width) * x), top: Math.round((ih - height) * y), width, height };
}
