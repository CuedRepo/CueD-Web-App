"use server";

import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { requireStudioAction } from "@/lib/dashboard";
import { hallDbError, parseHall } from "@/lib/hall-input";
import { parseBlock, validateWeek } from "@/lib/venues";

/**
 * Halls tab actions. The studio always comes from the login, never from the form; row-level security (migration 0024)
 * also limits every write to the studio's own halls.
 */
const back = (q: string, hall?: string) => `/dashboard/halls?${q}${hall ? `&hall=${hall}#hall-${hall}` : ""}`;
const fail = (msg: string, hall?: string): never => redirect(back(`err=${encodeURIComponent(msg.slice(0, 160))}`, hall));

function refresh() {
  revalidatePath("/dashboard/halls");
}

/**
 * Adds a hall, or saves one (when the form carries an id). The hall, hours and block forms get problems back as
 * { error } and show them in place (KeepForm), keeping what was typed.
 */
export async function saveHall(formData: FormData): Promise<{ error: string } | undefined> {
  const { db, studioId } = await requireStudioAction();
  const id = String(formData.get("id") ?? "") || undefined;
  const raw: Record<string, unknown> = Object.fromEntries(formData);
  raw.facilities = formData.getAll("facilities");
  raw.active = id ? formData.get("active") === "on" : true;
  const parsed = parseHall(raw, { studioId });
  if ("error" in parsed) return { error: parsed.error };
  const row = (parsed as { data: Record<string, unknown> }).data;
  let hallId = id;
  if (id) {
    const { data, error } = await db.from("studio_halls").update(row).eq("id", id).eq("studio_id", studioId).select("id");
    if (error || !data?.length) return { error: hallDbError(error?.message).message };
  } else {
    const { data: last } = await db.from("studio_halls").select("sort").eq("studio_id", studioId).order("sort", { ascending: false }).limit(1).maybeSingle();
    const { data, error } = await db.from("studio_halls").insert({ ...row, studio_id: studioId, sort: ((last?.sort as number | undefined) ?? -1) + 1 }).select("id").single();
    if (error || !data) return { error: hallDbError(error?.message).message };
    hallId = data!.id as string;
  }
  refresh();
  redirect(back(`saved=${id ? "hall" : "added"}`, hallId));
}

/** Shows or hides a hall from artists (inactive halls also leave the workshop form's hall list). */
export async function setHallActive(formData: FormData) {
  const { db, studioId } = await requireStudioAction();
  const id = String(formData.get("id") ?? "");
  const active = formData.get("active") === "true";
  const { data, error } = await db.from("studio_halls").update({ active }).eq("id", id).eq("studio_id", studioId).select("id");
  if (error || !data?.length) fail("Couldn't change that hall. Try again.", id);
  refresh();
  redirect(back(`saved=${active ? "on" : "off"}`, id));
}

/** Removes a hall, its hours and blocks. Workshops in it keep running; they just no longer name a hall. */
export async function removeHall(formData: FormData) {
  const { db, studioId } = await requireStudioAction();
  const id = String(formData.get("id") ?? "");
  if (formData.get("confirm") !== "yes") fail("Tick the box to confirm removing the hall.", id);
  const { data, error } = await db.from("studio_halls").delete().eq("id", id).eq("studio_id", studioId).select("id");
  if (error || !data?.length) fail("Couldn't remove that hall. Try again.", id);
  refresh();
  redirect(back("saved=removed"));
}

/** Replaces the hall's whole week of open hours (from the hours editor's hidden JSON field). */
export async function saveHours(formData: FormData): Promise<{ error: string } | undefined> {
  const { db } = await requireStudioAction();
  const hallId = String(formData.get("hall_id") ?? "");
  let raw: unknown;
  try { raw = JSON.parse(String(formData.get("hours_json") ?? "[]")); } catch { raw = null; }
  const week = validateWeek(raw);
  if ("error" in week) return { error: week.error };
  const { error } = await db.rpc("set_hall_hours", { p_hall: hallId, p_hours: (week as { data: unknown }).data });
  if (error) return { error: error.message.includes("not your hall") ? "That hall isn't yours." : hallDbError(error.message).message };
  refresh();
  redirect(back("saved=hours", hallId));
}

/** Blocks a whole day, or some hours of a day, with an optional private reason. */
export async function addBlock(formData: FormData): Promise<{ error: string } | undefined> {
  const { db, studioId } = await requireStudioAction();
  const hallId = String(formData.get("hall_id") ?? "");
  const parsed = parseBlock(Object.fromEntries(formData));
  if ("error" in parsed) return { error: parsed.error };
  const { data: hall } = await db.from("studio_halls").select("id").eq("id", hallId).eq("studio_id", studioId).maybeSingle();
  if (!hall) return { error: "That hall isn't yours." };
  const { error } = await db.from("hall_blocks").insert({ ...(parsed as { data: Record<string, unknown> }).data, hall_id: hallId });
  if (error) return { error: "Couldn't block that time. Try again." };
  refresh();
  redirect(back("saved=blocked", hallId));
}

export async function removeBlock(formData: FormData) {
  const { db } = await requireStudioAction();
  const hallId = String(formData.get("hall_id") ?? "");
  const { data, error } = await db.from("hall_blocks").delete().eq("id", String(formData.get("block_id") ?? "")).eq("hall_id", hallId).select("id");
  if (error || !data?.length) fail("Couldn't remove that block. Try again.", hallId);
  refresh();
  redirect(back("saved=unblocked", hallId));
}
