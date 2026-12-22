"use server";

import { revalidatePath } from "next/cache";
import { getViewer } from "@/lib/supabase";
import { getAdminSupabase } from "@/lib/admin";
import { uploadPortrait } from "@/lib/about-server";
import { nameKey } from "@/lib/artist-photos";
import type { FormResult } from "@/components/KeepForm";

/**
 * Admin → Artists → Artist photos: saves a face for an artist name (new or replacing one) in the artist photo database
 * (artist_photos, 0043). Every workshop with that artist name and no poster shows it at once.
 */
export async function saveArtistPhoto(fd: FormData): Promise<FormResult> {
  const { profile } = await getViewer();
  if (profile?.role !== "admin") return { error: "Sign in as admin to save." };
  const db = getAdminSupabase();
  if (!db) return { error: "Add SUPABASE_SERVICE_ROLE_KEY in Vercel to upload photos." };
  const name = String(fd.get("name") ?? "").replace(/\s+/g, " ").trim().slice(0, 80);
  if (!name) return { error: "Type the artist's name as it appears on the workshop." };
  const file = fd.get("photo");
  if (!(file instanceof File) || file.size === 0) return { error: "Choose a photo." };
  let url: string;
  try { url = await uploadPortrait(file, "artist-photos"); } catch (e) { return { error: (e as Error).message }; }
  const { error } = await db.from("artist_photos").upsert({ name_key: nameKey(name), name, photo_url: url, source: "upload", updated_at: new Date().toISOString() });
  if (error) return { error: error.code === "42P01" ? "Run migration 0043 in Supabase first." : `Couldn't save: ${error.message}` };
  revalidatePath("/", "layout");
  return { go: `/admin?tab=artists&aphoto=${encodeURIComponent(name)}#artist-photos` };
}

/** Removes an artist's photo from the database (the card falls back to the drawn initials). */
export async function removeArtistPhoto(fd: FormData) {
  const { profile } = await getViewer();
  if (profile?.role !== "admin") return;
  const key = String(fd.get("key") ?? "");
  await getAdminSupabase()?.from("artist_photos").delete().eq("name_key", key);
  revalidatePath("/", "layout");
}

/** Admin → Artists → Artist bios: one short line for an artist's page (artist_bios, 0046). Empty removes it. */
export async function saveArtistBio(fd: FormData): Promise<FormResult> {
  const { profile } = await getViewer();
  if (profile?.role !== "admin") return { error: "Sign in as admin to save." };
  const db = getAdminSupabase();
  if (!db) return { error: "Add SUPABASE_SERVICE_ROLE_KEY in Vercel to save bios." };
  const name = String(fd.get("name") ?? "").replace(/\s+/g, " ").trim().slice(0, 80);
  if (!name) return { error: "Type the artist's name as it appears on the workshop." };
  const bio = String(fd.get("bio") ?? "").replace(/\s+/g, " ").trim();
  if (bio.length > 280) return { error: "Keep the bio to one or two lines (280 characters)." };
  const { error } = bio
    ? await db.from("artist_bios").upsert({ name_key: nameKey(name), name, bio, updated_at: new Date().toISOString() })
    : await db.from("artist_bios").delete().eq("name_key", nameKey(name));
  if (error) return { error: error.code === "42P01" ? "Run migration 0046 in Supabase first." : `Couldn't save: ${error.message}` };
  revalidatePath("/artists", "layout");
  return { go: `/admin?tab=artists&abio=${encodeURIComponent(name)}#artist-bios` };
}
