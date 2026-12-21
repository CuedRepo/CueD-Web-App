import "server-only";
import { cache } from "react";
import { getAdminSupabase } from "@/lib/admin";
import { anonClient } from "@/lib/auth";
import { MEDIA_BUCKET, mediaBase } from "@/lib/media";
import { photoBoxFromGrey } from "@/lib/photo-box";
import { ABOUT_KEY, DEFAULT_ABOUT, normalizeAbout, type AboutContent } from "@/lib/about";

/** The About page's content: what the admin saved (site_settings "about_page"), else the defaults. */
export const getAbout = cache(async (): Promise<AboutContent> => {
  if (!process.env.NEXT_PUBLIC_SUPABASE_URL) return DEFAULT_ABOUT;
  const db = getAdminSupabase() ?? anonClient();
  const { data, error } = await db.from("site_settings").select("value").eq("key", ABOUT_KEY).maybeSingle();
  if (error || !data) return DEFAULT_ABOUT;
  return normalizeAbout(data.value);
});

/** Stores the content. The caller must already have checked that the user is an admin. */
export async function saveAbout(content: AboutContent, userId: string): Promise<boolean> {
  const db = getAdminSupabase();
  if (!db) return false;
  const { error } = await db.from("site_settings")
    .upsert({ key: ABOUT_KEY, value: content, updated_at: new Date().toISOString(), updated_by: userId });
  return !error;
}

const PHOTO_DIR = "about";
const MAX_BYTES = 8 * 1024 * 1024;

/**
 * Saves a founder photo: cropped to the card's 4:5 shape around the most interesting part (usually the person),
 * 800×1000 WebP, in the public workshop-media bucket under about/. Returns its URL. Throws with a message to show.
 */
export async function uploadFounderPhoto(file: File): Promise<string> {
  return uploadPortrait(file, PHOTO_DIR);
}

/** Same crop and size as a founder photo, saved under `dir` in the workshop-media bucket (also artist photos). */
export async function uploadPortrait(file: File, dir: string): Promise<string> {
  const db = getAdminSupabase();
  if (!db) throw new Error("Add SUPABASE_SERVICE_ROLE_KEY in Vercel to upload photos.");
  if (!file.type.startsWith("image/")) throw new Error(`${file.name} isn't a photo.`);
  if (file.size > MAX_BYTES) throw new Error(`${file.name} is too big (8 MB at most).`);
  const { default: sharp } = await import("sharp");
  let webp: Buffer;
  try {
    const upright = await sharp(Buffer.from(await file.arrayBuffer()), { failOn: "none" }).rotate().toBuffer();
    const box = await photoBox(upright);
    webp = await sharp(upright).extract(box)
      .resize(800, 1000, { fit: "cover", position: sharp.strategy.attention, withoutEnlargement: false })
      .webp({ quality: 82 }).toBuffer();
  } catch {
    throw new Error(`Couldn't read ${file.name}. Try a JPG or PNG.`);
  }
  const path = `${dir}/${crypto.randomUUID()}.webp`;
  const bucket = db.storage.from(MEDIA_BUCKET);
  const { error } = await bucket.upload(path, webp, { contentType: "image/webp", cacheControl: "31536000", upsert: false });
  if (error) throw new Error(`Couldn't save the photo: ${error.message}`);
  return bucket.getPublicUrl(path).data.publicUrl;
}

/** The part of an image that is the photo: without the bars around it when it's a phone screenshot (lib/photo-box.ts). */
async function photoBox(img: Buffer): Promise<{ left: number; top: number; width: number; height: number }> {
  const { default: sharp } = await import("sharp");
  const n = 200;
  const meta = await sharp(img).metadata();
  const W = meta.width ?? 1, H = meta.height ?? 1;
  const grey = await sharp(img).greyscale().resize(n, n, { fit: "fill" }).raw().toBuffer();
  const f = photoBoxFromGrey(grey, n);
  if (!f) return { left: 0, top: 0, width: W, height: H };
  const [t, b, l, r] = f;
  const top = Math.floor(t * H), left = Math.floor(l * W);
  return { left, top, width: Math.max(1, Math.ceil(r * W) - left), height: Math.max(1, Math.ceil(b * H) - top) };
}

/** Deletes uploaded founder photos that are no longer used (only ones in our about/ folder). */
export async function removeFounderPhotos(urls: string[]): Promise<void> {
  const db = getAdminSupabase();
  const base = mediaBase();
  if (!db || !base) return;
  const paths = urls.filter((u) => u.startsWith(base + PHOTO_DIR + "/")).map((u) => u.slice(base.length));
  if (paths.length) await db.storage.from(MEDIA_BUCKET).remove(paths);
}
