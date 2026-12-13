import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import {
  parsePaymentInfo, parseRegularClass, parseSlots, regularsDbError, type PaymentInfo, type Plan, type RegularClass,
  type RegularClassInput, type RegularSlot,
} from "./regulars";

// Regulars (migration 0038) on the server, for the studio dashboard and the studio API. Callers pass the signed-in
// studio's own client, so row-level security limits every read and write to that studio.

export const CLASS_FIELDS =
  "id, studio_id, title, style, level, age_group, teacher_id, teacher_name, hall_id, description, capacity, price_monthly_inr, " +
  "price_dropin_inr, trial_price_inr, pack_classes, pack_price_inr, starts_on, ends_on, status, sort";
const PAYMENT_FIELDS = "payee_name, upi_id, qr_url, bank_account_name, bank_account_no, bank_ifsc";
export const ENROLLMENT_FIELDS =
  "id, class_id, name, phone, email, plan, amount_inr, ref_code, utr, proof_url, starts_on, status, studio_note, decided_at, created_at";

export type Enrollment = {
  id: string; class_id: string; name: string; phone: string; email: string | null; plan: Plan; amount_inr: number;
  ref_code: string; utr: string | null; proof_url: string | null; starts_on: string | null;
  status: "requested" | "confirmed" | "rejected" | "cancelled"; studio_note: string | null; decided_at: string | null; created_at: string;
  class: { title: string } | null;
};

const hm = (t: string) => String(t).slice(0, 5);
const sortSlots = (s: RegularSlot[]) => [...s].sort((a, b) => a.weekday - b.weekday || a.starts.localeCompare(b.starts));
type Fail = { error: string; status: number; code: string };
const dbFail = (message?: string): Fail => { const e = regularsDbError(message); return { error: e.message, status: e.status, code: e.code }; };

/** A studio's classes with their weekly times, in order (paused ones too: it's the owner reading). null before 0038. */
export async function listRegularClasses(db: SupabaseClient, studioId: string): Promise<RegularClass[] | null> {
  const { data, error } = await db.from("regular_classes")
    .select(`${CLASS_FIELDS}, slots:regular_slots(weekday, starts, duration_minutes)`)
    .eq("studio_id", studioId).order("sort").order("created_at");
  if (error) return null;
  return ((data ?? []) as unknown as RegularClass[]).map((c) => ({
    ...c, slots: sortSlots((c.slots ?? []).map((s) => ({ weekday: s.weekday, starts: hm(s.starts), duration_minutes: s.duration_minutes }))),
  }));
}

/**
 * Adds a class (no `id`) or saves one, then replaces its weekly times. `raw` is the form or API body; `raw.slots` the
 * week. A new class that fails on its times is removed again, so the studio never ends up with a class without times.
 */
export async function saveRegularClass(db: SupabaseClient, studioId: string, raw: Record<string, unknown>, id?: string):
  Promise<{ id: string } | Fail> {
  const parsed = parseRegularClass(raw, { partial: !!id });
  if ("error" in parsed) return { error: parsed.error, status: 400, code: "invalid_class" };
  const slots = raw.slots === undefined && id ? null : parseSlots(raw.slots);
  if (slots && "error" in slots) return { error: slots.error, status: 400, code: "invalid_slots" };
  const row: Partial<RegularClassInput> = parsed.data;
  let classId = id;
  if (id) {
    if (Object.keys(row).length) {
      const { data, error } = await db.from("regular_classes").update(row).eq("id", id).eq("studio_id", studioId).select("id");
      if (error) return dbFail(error.message);
      if (!data?.length) return { error: "That class wasn't found.", status: 404, code: "not_found" };
    }
  } else {
    const { data: last } = await db.from("regular_classes").select("sort").eq("studio_id", studioId).order("sort", { ascending: false }).limit(1).maybeSingle();
    const { data, error } = await db.from("regular_classes")
      .insert({ ...row, studio_id: studioId, sort: ((last?.sort as number | undefined) ?? -1) + 1 }).select("id").single();
    if (error || !data) return dbFail(error?.message);
    classId = data.id as string;
  }
  if (slots) {
    const { error } = await db.rpc("set_regular_slots", { p_class: classId, p_slots: slots.data });
    if (error) {
      if (!id) await db.from("regular_classes").delete().eq("id", classId!);
      return dbFail(error.message);
    }
  }
  return { id: classId! };
}

/** Deletes a class. Refused (409 has_requests) once anyone has asked to join it: pause it instead. */
export async function deleteRegularClass(db: SupabaseClient, studioId: string, id: string): Promise<{ ok: true } | Fail> {
  const { data, error } = await db.from("regular_classes").delete().eq("id", id).eq("studio_id", studioId).select("id");
  if (error) return dbFail(error.message);
  if (!data?.length) return { error: "That class wasn't found.", status: 404, code: "not_found" };
  return { ok: true };
}

/** The studio's payment details, or null when none are saved. */
export async function getPaymentInfo(db: SupabaseClient, studioId: string): Promise<PaymentInfo | null> {
  const { data, error } = await db.from("studio_payment_info").select(PAYMENT_FIELDS).eq("studio_id", studioId).maybeSingle();
  if (error || !data) return null;
  return data as PaymentInfo;
}

/** Saves the studio's payment details (all fields at once; empty ones are cleared). */
export async function savePaymentInfo(db: SupabaseClient, studioId: string, raw: Record<string, unknown>, admin = false):
  Promise<{ data: PaymentInfo } | Fail> {
  const parsed = parsePaymentInfo(raw, { studioId, admin });
  if ("error" in parsed) return { error: parsed.error, status: 400, code: "invalid_payment_info" };
  const { error } = await db.from("studio_payment_info").upsert({ studio_id: studioId, ...parsed.data }, { onConflict: "studio_id" });
  if (error) return dbFail(error.message);
  return { data: parsed.data };
}

/** Join requests: waiting ones (oldest first, so nobody waits longest) and the last 60 days of decided ones. */
export async function listEnrollments(db: SupabaseClient, studioId: string): Promise<{ waiting: Enrollment[]; decided: Enrollment[] } | null> {
  const since = new Date(Date.now() - 60 * 86_400_000).toISOString();
  const [w, d] = await Promise.all([
    db.from("regular_enrollments").select(`${ENROLLMENT_FIELDS}, class:regular_classes(title)`)
      .eq("studio_id", studioId).eq("status", "requested").order("created_at"),
    db.from("regular_enrollments").select(`${ENROLLMENT_FIELDS}, class:regular_classes(title)`)
      .eq("studio_id", studioId).neq("status", "requested").gte("created_at", since).order("decided_at", { ascending: false }).limit(200),
  ]);
  if (w.error || d.error) return null;
  return { waiting: (w.data ?? []) as unknown as Enrollment[], decided: (d.data ?? []) as unknown as Enrollment[] };
}

/** How many join requests wait for the studio (the dashboard tab's badge). 0 before migration 0038. */
export async function waitingEnrollmentCount(db: SupabaseClient, studioId: string): Promise<number> {
  const { count, error } = await db.from("regular_enrollments").select("id", { count: "exact", head: true })
    .eq("studio_id", studioId).eq("status", "requested");
  return error ? 0 : count ?? 0;
}

/** Confirms or rejects a waiting request (a rejection needs a reason, which the dancer sees). */
export async function decideEnrollment(db: SupabaseClient, id: string, status: "confirmed" | "rejected", note?: string | null): Promise<{ ok: true } | Fail> {
  const { error } = await db.rpc("decide_regular_enrollment", { p_enrollment: id, p_status: status, p_note: note ?? null });
  if (error) return dbFail(error.message.includes("not your request") ? "not your request" : error.message);
  return { ok: true };
}
