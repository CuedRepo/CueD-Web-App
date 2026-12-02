import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import { supabaseConfigured } from "./supabase";
import { SAMPLE_HALLS, sampleHallBlocks } from "./sample-data";
import { freeWindows, type Busy, type DayWindows } from "./venues";
import type { HallBlock, StudioHall } from "./types";

// Studio halls (part B) on the server: reading halls, hours, blocks and busy times. Row-level security (migration
// 0024) decides who sees what; callers pass the signed-in user's client.

export const HALL_FIELDS = "id, studio_id, name, capacity_people, size_sqft, floor, facilities, photo_url, notes, active, sort";

/** "10:00:00" (Postgres time) -> "10:00"; 24:00 stays 24:00. */
const hm = (t: string) => String(t).slice(0, 5);

/** A studio's halls with their weekly hours, in order. null when migration 0024 hasn't run. */
export async function listHalls(db: SupabaseClient | null, studioId: string, opts: { activeOnly?: boolean } = {}): Promise<StudioHall[] | null> {
  if (!supabaseConfigured || !db) return SAMPLE_HALLS.filter((h) => h.studio_id === studioId && (!opts.activeOnly || h.active));
  let q = db.from("studio_halls").select(`${HALL_FIELDS}, hours:hall_hours(weekday, opens, closes)`).eq("studio_id", studioId);
  if (opts.activeOnly) q = q.eq("active", true);
  const { data, error } = await q.order("sort").order("created_at");
  if (error) return null;
  return ((data ?? []) as unknown as StudioHall[]).map((h) => ({
    ...h, facilities: h.facilities ?? [],
    hours: (h.hours ?? []).map((r) => ({ weekday: r.weekday, opens: hm(r.opens), closes: hm(r.closes) }))
      .sort((a, b) => a.weekday - b.weekday || a.opens.localeCompare(b.opens)),
  }));
}

/** Every studio's active halls with hours (for the Venues page). Row security limits this to studios, artists and admin. */
export async function listActiveHallsAll(db: SupabaseClient | null): Promise<StudioHall[]> {
  if (!supabaseConfigured || !db) return SAMPLE_HALLS.filter((h) => h.active);
  const { data, error } = await db.from("studio_halls").select(`${HALL_FIELDS}, hours:hall_hours(weekday, opens, closes)`).eq("active", true).order("sort").limit(1000);
  if (error) return [];
  return ((data ?? []) as unknown as StudioHall[]).map((h) => ({
    ...h, facilities: h.facilities ?? [],
    hours: (h.hours ?? []).map((r) => ({ weekday: r.weekday, opens: hm(r.opens), closes: hm(r.closes) })).sort((x, y) => x.weekday - y.weekday || x.opens.localeCompare(y.opens)),
  }));
}

/** One hall of this studio (with hours), or null. */
export async function getHall(db: SupabaseClient | null, studioId: string, hallId: string): Promise<StudioHall | null> {
  return (await listHalls(db, studioId))?.find((h) => h.id === hallId) ?? null;
}

/** Blocks of these halls that end after `fromIso`, soonest first (studio and admin only, by row security). */
export async function listBlocks(db: SupabaseClient | null, hallIds: string[], fromIso = new Date().toISOString()): Promise<HallBlock[]> {
  if (!hallIds.length) return [];
  if (!supabaseConfigured || !db) return sampleHallBlocks().filter((b) => hallIds.includes(b.hall_id) && b.ends_at > fromIso);
  const { data } = await db.from("hall_blocks").select("id, hall_id, starts_at, ends_at, reason").in("hall_id", hallIds).gt("ends_at", fromIso).order("starts_at").limit(500);
  return (data ?? []) as HallBlock[];
}

/**
 * Busy times of these halls between two instants, from hall_busy() in the database: blocks, workshops in the hall and
 * the studio's workshops with no hall, already given per hall. Nothing private comes back.
 */
export async function hallBusy(db: SupabaseClient | null, hallIds: string[], fromIso: string, toIso: string): Promise<Busy[]> {
  if (!hallIds.length) return [];
  if (!supabaseConfigured || !db) return sampleHallBlocks().filter((b) => hallIds.includes(b.hall_id)).map((b) => ({ hall_id: b.hall_id, starts_at: b.starts_at, ends_at: b.ends_at }));
  const { data, error } = await db.rpc("hall_busy", { hall_ids: hallIds, from_ts: fromIso, to_ts: toIso });
  if (error) return [];
  return ((data ?? []) as { hall_id: string; starts_at: string; ends_at: string }[]).map((r) => ({ hall_id: r.hall_id, starts_at: r.starts_at, ends_at: r.ends_at }));
}

/** Free windows of each hall from `fromDay` for `days` days, exactly as artists will see them. */
export async function hallWindows(db: SupabaseClient | null, halls: StudioHall[], fromDay: string, days: number): Promise<Map<string, DayWindows[]>> {
  const from = new Date(`${fromDay}T00:00:00+05:30`);
  const to = new Date(from.getTime() + days * 86_400_000);
  const busy = await hallBusy(db, halls.map((h) => h.id), from.toISOString(), to.toISOString());
  // hall_busy already lists each busy time under every hall it affects, so match on hall_id only.
  return new Map(halls.map((h) => [h.id, freeWindows(h, h.hours, [], busy.filter((b) => b.hall_id === h.id), fromDay, days)]));
}
