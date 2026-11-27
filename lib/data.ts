import { getSupabase } from "./supabase";
import { SAMPLE_STUDIOS, SAMPLE_WORKSHOPS } from "./sample-data";
import type { Studio, Workshop } from "./types";

const WORKSHOP_FIELDS =
  "id, title, choreographer_name, style, level, starts_at, duration_minutes, price_inr, registration_url, is_sample, status, studio:studios!inner(slug, name, area)";

/** Approved workshops that haven't finished yet, soonest first. */
export async function getUpcomingWorkshops(): Promise<Workshop[]> {
  const supabase = await getSupabase();
  const since = new Date(Date.now() - 3 * 3600_000).toISOString();
  if (!supabase) return SAMPLE_WORKSHOPS.filter((w) => w.starts_at >= since);
  const { data, error } = await supabase
    .from("workshops")
    .select(WORKSHOP_FIELDS)
    .eq("status", "approved")
    .gte("starts_at", since)
    .order("starts_at");
  if (error) throw error;
  return data as unknown as Workshop[];
}

export async function getPendingWorkshops(): Promise<Workshop[]> {
  const supabase = await getSupabase();
  if (!supabase) return [];
  const { data, error } = await supabase
    .from("workshops")
    .select(WORKSHOP_FIELDS)
    .eq("status", "pending")
    .order("created_at");
  if (error) throw error;
  return data as unknown as Workshop[];
}

export async function getStudios(): Promise<Studio[]> {
  const supabase = await getSupabase();
  if (!supabase) return SAMPLE_STUDIOS;
  const { data, error } = await supabase
    .from("studios")
    .select("id, slug, name, area, instagram, website, description")
    .order("name");
  if (error) throw error;
  return data as Studio[];
}

export async function getStudio(slug: string): Promise<Studio | null> {
  return (await getStudios()).find((s) => s.slug === slug) ?? null;
}
