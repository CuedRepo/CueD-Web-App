import "server-only";
import { redirect } from "next/navigation";
import type { SupabaseClient } from "@supabase/supabase-js";
import { getSupabase, getViewer } from "./supabase";

/** Every /dashboard tab: studio logins only (the admin has /admin). Returns the caller's own studio. */
export async function requireStudioPage() {
  const { user, profile } = await getViewer();
  if (!user) redirect("/login?as=studio");
  if (profile?.role === "admin") redirect("/admin");
  if (profile?.role !== "studio" || !profile.studio_id) redirect("/");
  const db = (await getSupabase()) as unknown as SupabaseClient;
  return { user, studioId: profile.studio_id, db };
}

/** Server actions on the dashboard: the studio always comes from the login, never from the form. */
export async function requireStudioAction() {
  const supabase = await getSupabase();
  const { user, profile } = await getViewer();
  if (!supabase || profile?.role !== "studio" || !profile.studio_id) redirect("/login?as=studio");
  return { db: supabase as unknown as SupabaseClient, userId: user?.id ?? null, studioId: profile.studio_id };
}

export { defaultWorkshop, pickerOrder } from "./dashboard-order";
