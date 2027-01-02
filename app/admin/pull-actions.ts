"use server";

import { revalidatePath } from "next/cache";
import { getViewer } from "@/lib/supabase";
import { getAdminSupabase } from "@/lib/admin";
import { runPull, type PullResult } from "@/lib/manual-listings-server";

export type PullState = { text: string; result?: PullResult; applied?: boolean; error?: string };

/** Admin → Imports → "Add from an Instagram pull": Check shows what's new; Add new ones adds them. */
export async function pullListings(_prev: PullState, form: FormData): Promise<PullState> {
  const text = String(form.get("pull") ?? "").slice(0, 200_000);
  const { profile } = await getViewer();
  const db = profile?.role === "admin" ? getAdminSupabase() : null;
  if (!db) return { text, error: "Sign in as admin." };
  let raw: unknown;
  try { raw = JSON.parse(text); } catch { return { text, error: "That isn't JSON. Paste the .json file's text." }; }
  const apply = form.get("go") === "add";
  const result = await runPull(db, raw, apply);
  if (apply && result.added) revalidatePath("/", "layout");
  return { text, result, applied: apply, error: result.error };
}
