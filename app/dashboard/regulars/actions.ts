"use server";

import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { requireStudioAction } from "@/lib/dashboard";
import { decideEnrollment, deleteRegularClass, saveRegularClass } from "@/lib/regulars-server";

/**
 * Regulars tab actions. The studio always comes from the login, never from the form; row-level security (migration
 * 0038) also limits every write to the studio's own classes and requests.
 */
const back = (q: string, cls?: string) => `/dashboard/regulars?${q}${cls ? `&class=${cls}#c-${cls}` : ""}`;
const fail = (msg: string, cls?: string): never => redirect(back(`err=${encodeURIComponent(msg.slice(0, 160))}`, cls));

function refresh() {
  revalidatePath("/dashboard", "layout");
  revalidatePath("/regulars", "layout");
}

/** The class form's fields as the shape parseRegularClass and parseSlots expect. */
function fromForm(f: FormData): Record<string, unknown> {
  const s = (k: string) => String(f.get(k) ?? "");
  const teacher = s("teacher");
  const trial = s("trial");
  let slots: unknown;
  try { slots = JSON.parse(s("slots_json") || "[]"); } catch { slots = null; }
  return {
    title: s("title"), style: s("style"), level: s("level"), age_group: s("age_group"),
    teacher_id: teacher.startsWith("t:") ? teacher.slice(2) : "",
    teacher_name: teacher === "other" ? s("teacher_name") : "",
    hall_id: s("hall_id"), description: s("description"), capacity: s("capacity"),
    price_monthly_inr: s("price_monthly_inr"), price_dropin_inr: s("price_dropin_inr"),
    trial_price_inr: trial === "free" ? "0" : trial === "paid" ? s("trial_price_inr") || "x" : "",
    pack_classes: s("pack_classes"), pack_price_inr: s("pack_price_inr"),
    starts_on: s("starts_on"), ends_on: s("ends_on"),
    // Only the Add form has a status field; editing keeps the class's status (the Pause / Mark full buttons set it).
    status: f.has("status") ? s("status") : undefined,
    slots,
  };
}

/**
 * Adds a class, or saves one (when the form carries an id), with its weekly times. A problem comes back as { error }
 * so the form (KeepForm) shows it without reloading and the studio keeps what they typed.
 */
export async function saveClass(formData: FormData): Promise<{ error: string } | undefined> {
  const { db, studioId } = await requireStudioAction();
  const id = String(formData.get("id") ?? "") || undefined;
  const r = await saveRegularClass(db, studioId, fromForm(formData), id);
  if ("error" in r) return { error: r.error };
  refresh();
  redirect(back(`saved=${id ? "class" : "added"}`, (r as { id: string }).id));
}

/** Active (dancers can join), full (shown, can't join) or paused (hidden from dancers). */
export async function setClassStatus(formData: FormData) {
  const { db, studioId } = await requireStudioAction();
  const id = String(formData.get("id") ?? "");
  const status = String(formData.get("status") ?? "");
  if (!["active", "full", "paused"].includes(status)) fail("Pick active, full or paused.", id);
  const { data, error } = await db.from("regular_classes").update({ status }).eq("id", id).eq("studio_id", studioId).select("id");
  if (error || !data?.length) fail("Couldn't change that class. Try again.", id);
  refresh();
  redirect(back(`saved=${status}`, id));
}

/** Deletes a class nobody has asked to join yet. */
export async function removeClass(formData: FormData) {
  const { db, studioId } = await requireStudioAction();
  const id = String(formData.get("id") ?? "");
  if (formData.get("confirm") !== "yes") fail("Tick the box to confirm deleting the class.", id);
  const r = await deleteRegularClass(db, studioId, id);
  if ("error" in r) fail(r.error, id);
  refresh();
  redirect(back("saved=removed"));
}

/** Confirms a join request once the studio has found the payment (or, for a free trial, just confirms the spot). */
export async function confirmRequest(formData: FormData) {
  const { db } = await requireStudioAction();
  const id = String(formData.get("id") ?? "");
  const r = await decideEnrollment(db, id, "confirmed");
  refresh();
  if ("error" in r) redirect(`/dashboard/regulars/requests?err=${encodeURIComponent(r.error)}#e-${id}`);
  redirect(`/dashboard/regulars/requests?done=confirmed&id=${id}#e-${id}`);
}

/** Rejects a join request with a reason the dancer sees. A problem comes back as { error }, keeping the typed reason. */
export async function rejectRequest(formData: FormData): Promise<{ error: string } | undefined> {
  const { db } = await requireStudioAction();
  const id = String(formData.get("id") ?? "");
  const own = String(formData.get("reason_text") ?? "").trim();
  const pick = String(formData.get("reason_pick") ?? "").trim();
  const r = await decideEnrollment(db, id, "rejected", own || pick);
  refresh();
  if ("error" in r) return { error: r.error };
  redirect(`/dashboard/regulars/requests?done=rejected&id=${id}#e-${id}`);
}
