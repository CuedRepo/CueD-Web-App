import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import { MEDIA_BUCKET } from "./media";

// Saves imported posters into the studio's own folder of the workshop-media bucket (migration 0039), so a listing
// keeps its poster when the studio's site changes, and the studio or the admin can reuse it or swap it in the
// workshop form. Each poster on a studio's site is saved once (studio_posters.source_url).

const UA = "cueD-listings/1.0 (+https://www.getcued.in; admin@getcued.in)";
/** Largest file we'll download. Copies are shrunk to WIDTH and saved as WebP, like posters uploaded in the form. */
const MAX_BYTES = 15 * 1024 * 1024;
const WIDTH = 1600;

/** True once migration 0039 has run (the table and the workshops column exist). Before that, imports work as before. */
export async function postersReady(db: SupabaseClient): Promise<boolean> {
  const [a, b] = await Promise.all([
    db.from("studio_posters").select("id").limit(1),
    db.from("workshops").select("imported_poster_url").limit(1),
  ]);
  return !a.error && !b.error;
}

/** The copies already saved for these source URLs, as source → our URL. */
export async function savedCopies(db: SupabaseClient, studioId: string, sources: string[]): Promise<Map<string, string>> {
  const found = new Map<string, string>();
  for (let i = 0; i < sources.length; i += 100) {
    const { data } = await db.from("studio_posters").select("source_url, url").eq("studio_id", studioId).in("source_url", sources.slice(i, i + 100));
    for (const r of data ?? []) found.set(r.source_url as string, r.url as string);
  }
  return found;
}

/** Downloads one poster, saves a WebP copy in the studio's folder and records it. Returns our URL. Throws on failure. */
export async function savePoster(db: SupabaseClient, studioId: string, source: string, label: string | null): Promise<string> {
  const res = await fetch(source, { headers: { "user-agent": UA, accept: "image/webp,image/jpeg,image/png,image/*;q=0.8" }, cache: "no-store", signal: AbortSignal.timeout(12_000) });
  if (!res.ok) throw new Error(`answered ${res.status}`);
  if (!(res.headers.get("content-type") ?? "image/").startsWith("image/")) throw new Error("not an image");
  if (Number(res.headers.get("content-length") ?? 0) > MAX_BYTES) throw new Error("image too big");
  const raw = Buffer.from(await res.arrayBuffer());
  if (raw.length > MAX_BYTES) throw new Error("image too big");
  const { default: sharp } = await import("sharp");
  const webp = await sharp(raw, { failOn: "none" }).rotate().resize({ width: WIDTH, withoutEnlargement: true }).webp({ quality: 82 }).toBuffer();

  const path = `${studioId}/${crypto.randomUUID()}.webp`;
  const bucket = db.storage.from(MEDIA_BUCKET);
  const { error: upErr } = await bucket.upload(path, webp, { contentType: "image/webp", cacheControl: "31536000", upsert: false });
  if (upErr) throw new Error(`couldn't save the copy: ${upErr.message}`);
  const url = bucket.getPublicUrl(path).data.publicUrl;

  const { error } = await db.from("studio_posters").insert({ studio_id: studioId, url, source_url: source, label: label?.slice(0, 160) || null });
  if (error) {
    // Saved at the same moment by another run: use that one and drop ours.
    await bucket.remove([path]);
    const again = (await savedCopies(db, studioId, [source])).get(source);
    if (again) return again;
    throw new Error(`couldn't record the copy: ${error.message}`);
  }
  return url;
}
