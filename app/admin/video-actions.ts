"use server";

import { revalidatePath } from "next/cache";
import { getViewer } from "@/lib/supabase";
import { getAdminSupabase } from "@/lib/admin";
import { youtubeQuery, youtubeWatchUrl, type YouTubeHit } from "@/lib/youtube";
import { searchYouTube } from "@/lib/youtube-server";

const ID = /^[0-9a-f-]{36}$/i;
const VID = /^[A-Za-z0-9_-]{11}$/;

async function adminDb() {
  const { profile } = await getViewer();
  if (profile?.role !== "admin") return null;
  return getAdminSupabase();
}

/** Admin → Videos: YouTube matches for one workshop's artist and song (or the admin's own search words). */
export async function findYouTubeVideos(workshopId: string, words?: string): Promise<{ hits: YouTubeHit[]; q: string } | { error: string }> {
  const db = await adminDb();
  if (!db) return { error: "Sign in as admin." };
  if (!ID.test(workshopId)) return { error: "Unknown workshop." };
  const { data: w } = await db.from("workshops").select("choreographer_name, song, collab_name").eq("id", workshopId).maybeSingle();
  if (!w) return { error: "Unknown workshop." };
  const q = (words ?? "").trim().slice(0, 120) || youtubeQuery(w);
  const r = await searchYouTube(q);
  return "error" in r ? r : { hits: r.hits, q };
}

/** Admin → Videos: sets the picked YouTube video as the workshop's video. Plays in the card like any YouTube link. */
export async function pickYouTubeVideo(workshopId: string, videoId: string): Promise<{ error: string } | { ok: true }> {
  const db = await adminDb();
  if (!db) return { error: "Sign in as admin." };
  if (!ID.test(workshopId) || !VID.test(videoId)) return { error: "That video can't be used." };
  const { error } = await db.from("workshops").update({ video_url: youtubeWatchUrl(videoId), video_kind: "youtube" }).eq("id", workshopId).is("video_url", null);
  if (error) return { error: "Couldn't save. Try again." };
  revalidatePath("/", "layout");
  return { ok: true };
}
