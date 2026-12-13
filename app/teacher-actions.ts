"use server";

import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { getSupabase, getViewer } from "@/lib/supabase";
import { cleanInstagram, safeUrl } from "@/lib/studio-profile";

/**
 * Teacher editor actions, used on My studio and in admin Studio setup.
 * A studio login always edits its own studio (any studio_id sent by the browser is ignored);
 * the site admin picks the studio. Row-level security on studio_teachers enforces the same rule.
 */
const BACK = new Set(["/studio", "/admin"]);

async function caller(formData: FormData) {
  const back = BACK.has(String(formData.get("back"))) ? String(formData.get("back")) : "/studio";
  const anchor = back === "/admin" ? "#studios" : "#teachers";
  const supabase = await getSupabase();
  const { profile } = await getViewer();
  let studioId: string | null = null;
  if (profile?.role === "admin") studioId = String(formData.get("studio_id") ?? "") || null;
  else if (profile?.role === "studio") studioId = profile.studio_id ?? null;
  if (!supabase || !studioId) redirect("/login?as=studio");
  return { supabase, studioId, done: (q: string) => `${back}?${q}${anchor}` };
}

function refresh() {
  revalidatePath("/studio");
  revalidatePath("/admin");
  revalidatePath("/studios", "layout");
}

/** A problem comes back as { error } (KeepForm shows it in place, keeping what was typed). */
export async function saveTeacher(formData: FormData): Promise<{ error: string } | undefined> {
  const { supabase, studioId, done } = await caller(formData);
  const name = String(formData.get("name") ?? "").trim().slice(0, 80);
  if (!name) return { error: "Add the teacher's name." };
  const row = { name, instagram: cleanInstagram(formData.get("instagram")), photo_url: safeUrl(formData.get("photo_url")) };
  const id = String(formData.get("teacher_id") ?? "");
  let error;
  if (id) {
    ({ error } = await supabase.from("studio_teachers").update(row).eq("id", id).eq("studio_id", studioId));
  } else {
    const { data: last } = await supabase.from("studio_teachers").select("sort").eq("studio_id", studioId).order("sort", { ascending: false }).limit(1).maybeSingle();
    ({ error } = await supabase.from("studio_teachers").insert({ ...row, studio_id: studioId, sort: ((last?.sort as number | undefined) ?? -1) + 1 }));
  }
  if (error) return { error: "Couldn't save that. Try again." };
  refresh();
  redirect(done("teacher=saved"));
}

export async function removeTeacher(formData: FormData) {
  const { supabase, studioId, done } = await caller(formData);
  const { error } = await supabase.from("studio_teachers").delete().eq("id", String(formData.get("teacher_id") ?? "")).eq("studio_id", studioId);
  refresh();
  redirect(done(error ? "teacher=err" : "teacher=removed"));
}

/** Moves a teacher one place up or down, then renumbers the studio's list 0, 1, 2… */
export async function moveTeacher(formData: FormData) {
  const { supabase, studioId, done } = await caller(formData);
  const id = String(formData.get("teacher_id") ?? "");
  const dir = formData.get("dir") === "up" ? -1 : 1;
  const { data } = await supabase.from("studio_teachers").select("id").eq("studio_id", studioId).order("sort").order("created_at");
  const ids = (data ?? []).map((r) => r.id as string);
  const i = ids.indexOf(id), j = i + dir;
  if (i >= 0 && j >= 0 && j < ids.length) {
    [ids[i], ids[j]] = [ids[j], ids[i]];
    await Promise.all(ids.map((tid, sort) => supabase.from("studio_teachers").update({ sort }).eq("id", tid).eq("studio_id", studioId)));
  }
  refresh();
  redirect(done("teacher=moved"));
}
