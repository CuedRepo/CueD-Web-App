// Studio photo gallery (round 3, item A): the rules shared by the API, the editors and the tests.
// Safe to import anywhere.
import { isMediaOfKind, isOwnMedia, mediaBase, MEDIA_BUCKET } from "./media";

/** Most photos a studio can show. The database enforces the same limit (migration 0022). */
export const GALLERY_MAX = 12;

/** How many of `adding` new photos still fit next to `current` ones (0 when full). */
export function photosThatFit(current: number, adding: number): number {
  return Math.max(0, Math.min(adding, GALLERY_MAX - Math.max(0, current)));
}

/** "8 / 12" */
export const galleryCount = (n: number) => `${n} / ${GALLERY_MAX}`;

/**
 * Null when the URL is a JPG, PNG or WebP that was uploaded into this studio's own folder of our bucket
 * (the admin may use any studio's folder only when it names that studio: pass that studio's id). Else the problem.
 */
export function photoUrlProblem(url: unknown, studioId: string, base = mediaBase()): string | null {
  const s = typeof url === "string" ? url.trim() : "";
  if (!s) return "Send the photo's public_url from POST /studio/uploads.";
  if (!isOwnMedia(s, studioId, false, base) || !isMediaOfKind(s, "photo")) return "That photo isn't one of this studio's uploads. Upload it again.";
  return null;
}

/** Storage path ({studio_id}/{uuid}.ext) of one of our uploads, for deleting the file. */
export function storagePath(url: string, base = mediaBase()): string | null {
  if (!base || !url.startsWith(base)) return null;
  const path = url.slice(base.length);
  return /^[0-9a-f-]{36}\/[0-9a-f-]{36}\.(jpg|png|webp)$/i.test(path) ? path : null;
}

export { MEDIA_BUCKET };

/** The ids in their new order after moving one a place up (-1) or down (+1). Unchanged at either end. */
export function moved(ids: string[], id: string, dir: -1 | 1): string[] {
  const i = ids.indexOf(id), j = i + dir;
  if (i < 0 || j < 0 || j >= ids.length) return ids;
  const next = [...ids];
  [next[i], next[j]] = [next[j], next[i]];
  return next;
}

/** A full new order from an app: must be exactly the current ids, each once. */
export function validOrder(current: string[], order: unknown): order is string[] {
  return Array.isArray(order) && order.length === current.length && new Set(order).size === order.length && order.every((id) => current.includes(id));
}

/** Database error from the 0022 trigger, as an API error. */
export function photoDbError(message: string | undefined): { status: number; code: string; message: string } {
  if (message?.includes("studio_photo_limit")) return { status: 409, code: "photo_limit", message: `You can show up to ${GALLERY_MAX} photos. Remove one to add another.` };
  if (message?.includes("studio_photo_url")) return { status: 400, code: "invalid_url", message: "That photo isn't one of this studio's uploads. Upload it again." };
  return { status: 500, code: "photo_failed", message: "Couldn't save the photo. Try again." };
}
