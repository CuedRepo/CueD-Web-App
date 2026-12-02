// Workshop posters and clips in the public `workshop-media` Storage bucket (migration 0019).
// Safe to import anywhere: it only reads the public Supabase URL.

export const MEDIA_BUCKET = "workshop-media";
/** poster and video belong to workshops; photo is a studio gallery photo (round 3). */
export type MediaKind = "poster" | "video" | "photo";

export const MEDIA_TYPES: Record<MediaKind, Record<string, string>> = {
  poster: { "image/jpeg": "jpg", "image/png": "png", "image/webp": "webp" },
  video: { "video/mp4": "mp4", "video/webm": "webm", "video/quicktime": "mov" },
  photo: { "image/jpeg": "jpg", "image/png": "png", "image/webp": "webp" },
};
export const MEDIA_MAX_BYTES: Record<MediaKind, number> = { poster: 5 * 1024 * 1024, video: 50 * 1024 * 1024, photo: 5 * 1024 * 1024 };

/** Public URL prefix of the bucket, e.g. https://xyz.supabase.co/storage/v1/object/public/workshop-media/ (null without Supabase). */
export function mediaBase(supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL): string | null {
  return supabaseUrl ? `${supabaseUrl.replace(/\/+$/, "")}/storage/v1/object/public/${MEDIA_BUCKET}/` : null;
}

const UUID = "[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}";
const OBJECT = new RegExp(`^(${UUID})/${UUID}\\.(jpg|png|webp|mp4|webm|mov)$`, "i");

/**
 * The studio folder of a file in our bucket, or null if the URL isn't one of our uploads.
 * Only exact {studio_id}/{uuid}.{ext} paths count, so nothing else can be passed off as an upload.
 */
export function mediaStudio(url: string, base = mediaBase()): string | null {
  if (!base || !url.startsWith(base)) return null;
  const m = url.slice(base.length).match(OBJECT);
  return m ? m[1].toLowerCase() : null;
}

/** True for a file uploaded to this studio's folder (the admin may use any studio's folder). */
export function isOwnMedia(url: string, studioId: string | null | undefined, admin = false, base = mediaBase()): boolean {
  const folder = mediaStudio(url, base);
  return !!folder && (admin || (!!studioId && folder === studioId.toLowerCase()));
}

const ARTIST_OBJECT = new RegExp(`^artists/(${UUID})/${UUID}\\.(jpg|png|webp)$`, "i");

/** The artist folder (their login's user id) of a photo in our bucket: artists/{user_id}/{uuid}.jpg|png|webp. */
export function mediaArtist(url: string, base = mediaBase()): string | null {
  if (!base || !url.startsWith(base)) return null;
  const m = url.slice(base.length).match(ARTIST_OBJECT);
  return m ? m[1].toLowerCase() : null;
}

/** True for a photo this person uploaded to their own artist folder (the admin may use any). */
export function isOwnArtistMedia(url: string, userId: string | null | undefined, admin = false, base = mediaBase()): boolean {
  const folder = mediaArtist(url, base);
  return !!folder && (admin || (!!userId && folder === userId.toLowerCase()));
}

/** True when the URL is a file in our bucket that has the given extension type (poster images or videos). */
export function isMediaOfKind(url: string, kind: MediaKind): boolean {
  const ext = url.split(".").pop()?.toLowerCase() ?? "";
  return Object.values(MEDIA_TYPES[kind]).includes(ext);
}
