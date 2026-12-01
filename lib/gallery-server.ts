import "server-only";
import { revalidatePath } from "next/cache";
import type { SupabaseClient } from "@supabase/supabase-js";
import { getAdminSupabase } from "./admin";
import { MEDIA_BUCKET, storagePath } from "./gallery";

export type PhotoRow = { id: string; url: string; sort: number };

/** The studio's photos in display order, read as the caller (row-level security applies). */
export async function listPhotos(db: SupabaseClient, studioId: string): Promise<PhotoRow[] | null> {
  const { data, error } = await db.from("studio_photos").select("id, url, sort").eq("studio_id", studioId).order("sort").order("created_at");
  return error ? null : (data as PhotoRow[]);
}

/** Saves a new order as sort 0, 1, 2… */
export async function saveOrder(db: SupabaseClient, studioId: string, ids: string[]) {
  const results = await Promise.all(ids.map((id, sort) => db.from("studio_photos").update({ sort }).eq("id", id).eq("studio_id", studioId)));
  return results.find((r) => r.error)?.error ?? null;
}

/** Best effort: deletes the photo's file from Storage. A failure never fails the request (the row is already gone). */
export async function removeFile(url: string) {
  const path = storagePath(url);
  const admin = getAdminSupabase();
  if (!path || !admin) return;
  const { error } = await admin.storage.from(MEDIA_BUCKET).remove([path]);
  if (error) console.warn("[gallery] couldn't delete the file:", error.message);
}

/** Studio pages, My studio and /admin show the change. */
export function refreshGalleryPages() {
  revalidatePath("/studios", "layout");
  revalidatePath("/studio");
  revalidatePath("/admin");
}
