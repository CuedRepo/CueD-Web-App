import "server-only";
import { getSupabase } from "./supabase";
import { getAdminSupabase } from "./admin";
import { getStudios, getTeachers } from "./data";
import { CLASS_FIELDS } from "./regulars-server";
import { istDay } from "./format";
import { canTakePayments, nextSession, parseJoin, regularsDbError, type PaymentInfo, type RegularClass } from "./regulars";
import type { Studio } from "./types";

// Regulars for dancers (migration 0038): the public list, one studio's classes, the payment details shown after
// tapping Join, and creating a join request. Payment details and join requests are private tables, so those go
// through the service role; everything else is public data.

export type PublicClass = RegularClass & {
  teacher: { name: string; instagram: string | null } | null;
  hall_name: string | null;
  /** The next class time (Bengaluru), for "Next: Mon 14 Dec, 7 PM" and the first class of a new join. */
  next: { day: string; starts: string } | null;
};
export type PublicStudioRegulars = { studio: Studio; classes: PublicClass[]; payments: boolean };

const hm = (t: string) => String(t).slice(0, 5);

/**
 * Every studio with at least one class dancers can see (active or full), A–Z, each with its classes in the studio's
 * order. `payments` says whether paid plans can be joined (the studio has a UPI ID, QR or bank account).
 */
export async function getPublicRegulars(slug?: string): Promise<PublicStudioRegulars[]> {
  const db = await getSupabase();
  if (!db) return [];
  const studios = await getStudios();
  const only = slug ? studios.find((s) => s.slug === slug) : null;
  if (slug && !only) return [];
  let q = db.from("regular_classes").select(`${CLASS_FIELDS}, slots:regular_slots(weekday, starts, duration_minutes)`).in("status", ["active", "full"]);
  if (only) q = q.eq("studio_id", only.id);
  const { data, error } = await q.order("sort").order("created_at");
  if (error) { console.warn("[regulars] couldn't load classes:", error.message); return []; }
  const classes = (data ?? []) as unknown as RegularClass[];
  if (!classes.length) return [];

  const studioIds = [...new Set(classes.map((c) => c.studio_id))];
  const hallIds = [...new Set(classes.map((c) => c.hall_id).filter(Boolean))] as string[];
  const admin = getAdminSupabase();
  const [teachers, halls, pays] = await Promise.all([
    only ? getTeachers(only.id) : getTeachers(),
    admin && hallIds.length ? admin.from("studio_halls").select("id, name").in("id", hallIds).then((r) => r.data ?? []) : Promise.resolve([]),
    admin ? admin.from("studio_payment_info").select("studio_id, upi_id, qr_url, bank_account_no").in("studio_id", studioIds).then((r) => r.data ?? []) : Promise.resolve([]),
  ]);
  const hallName = new Map((halls as { id: string; name: string }[]).map((h) => [h.id, h.name]));
  const canPay = new Set((pays as (PaymentInfo & { studio_id: string })[]).filter(canTakePayments).map((p) => p.studio_id));
  const now = Date.now();
  const today = istDay(new Date(now));

  const byStudio = new Map<string, PublicClass[]>();
  for (const c of classes) {
    const slots = (c.slots ?? []).map((s) => ({ weekday: s.weekday, starts: hm(s.starts), duration_minutes: s.duration_minutes }))
      .sort((a, b) => a.weekday - b.weekday || a.starts.localeCompare(b.starts));
    if (!slots.length) continue;
    // A batch that has ended is gone for dancers (its next batch, if the studio runs one, is a class of its own).
    if (c.ends_on && c.ends_on < today) continue;
    const t = teachers.find((x) => x.id === c.teacher_id);
    const n = nextSession({ ...c, slots }, now);
    const pc: PublicClass = {
      ...c, slots,
      teacher: t ? { name: t.name, instagram: t.instagram } : c.teacher_name ? { name: c.teacher_name, instagram: null } : null,
      hall_name: c.hall_id ? hallName.get(c.hall_id) ?? null : null,
      next: n ? { day: n.day, starts: n.slot.starts } : null,
    };
    byStudio.set(c.studio_id, [...(byStudio.get(c.studio_id) ?? []), pc]);
  }
  return studios.filter((s) => byStudio.has(s.id))
    .map((studio) => ({ studio, classes: byStudio.get(studio.id)!, payments: canPay.has(studio.id) }));
}

const REF_ALPHABET = "ABCDEFGHJKMNPQRSTUVWXYZ23456789";
const newRef = () => "CUED-" + Array.from(crypto.getRandomValues(new Uint8Array(4)), (b) => REF_ALPHABET[b % REF_ALPHABET.length]).join("");

/**
 * What a dancer needs to pay for one class: the studio's payment details and a fresh reference for the payment
 * note (not yet taken). null when the class can't be joined or the studio has no payment details.
 */
export async function getJoinPayment(classId: string): Promise<{ studio: string; payment: PaymentInfo; ref_code: string } | null> {
  const admin = getAdminSupabase();
  if (!admin) return null;
  const { data: c } = await admin.from("regular_classes").select("studio_id, status, studio:studios(name)").eq("id", classId).maybeSingle();
  if (!c || c.status !== "active") return null;
  const { data: p } = await admin.from("studio_payment_info").select("payee_name, upi_id, qr_url, bank_account_name, bank_account_no, bank_ifsc")
    .eq("studio_id", c.studio_id).maybeSingle();
  if (!canTakePayments(p as PaymentInfo | null)) return null;
  let ref = newRef();
  for (let i = 0; i < 5; i++) {
    const { data: taken } = await admin.from("regular_enrollments").select("id").eq("ref_code", ref).maybeSingle();
    if (!taken) break;
    ref = newRef();
  }
  const studio = (c.studio as unknown as { name: string } | null)?.name ?? "the studio";
  return { studio, payment: { ...(p as PaymentInfo), payee_name: (p as PaymentInfo).payee_name || studio }, ref_code: ref };
}

type JoinResult = { ok: true; id: string; ref_code: string; amount_inr: number; starts_on: string | null } | { ok: false; status: number; code: string; message: string };

/**
 * Creates a join request from the Join sheet or the app. The amount always comes from the class's own plan. Paid
 * plans need the payment's UTR. `ref_code` is the reference the dancer was shown (from getJoinPayment); if it was
 * taken meanwhile, a new one is made and returned.
 */
export async function createJoin(raw: Record<string, unknown>, userId: string | null): Promise<JoinResult> {
  const admin = getAdminSupabase();
  if (!admin) return { ok: false, status: 503, code: "not_configured", message: "Joining isn't switched on yet." };
  const classId = String(raw.class_id ?? "");
  const { data: c } = await admin.from("regular_classes")
    .select(`${CLASS_FIELDS}, slots:regular_slots(weekday, starts, duration_minutes)`).eq("id", classId).maybeSingle();
  if (!c) return { ok: false, status: 404, code: "not_found", message: "That class wasn't found." };
  const cls = c as unknown as RegularClass;
  const parsed = parseJoin(raw, cls);
  if ("error" in parsed) return { ok: false, status: 400, code: "invalid_join", message: parsed.error };
  const j = parsed.data;
  if (j.amount_inr > 0 && !j.utr) return { ok: false, status: 400, code: "utr_needed", message: "Add the UTR / transaction ID from your UPI or bank app, so the studio can find your payment." };
  const n = nextSession({ ...cls, slots: (cls.slots ?? []).map((s) => ({ ...s, starts: hm(s.starts) })) });
  const ref = typeof raw.ref_code === "string" && /^CUED-[A-Z2-9]{4}$/.test(raw.ref_code) ? raw.ref_code : null;
  const row = {
    class_id: j.class_id, studio_id: cls.studio_id, user_id: userId, name: j.name, phone: j.phone, email: j.email,
    plan: j.plan, amount_inr: j.amount_inr, utr: j.utr, starts_on: n?.day ?? cls.starts_on ?? null,
  };
  let r = await admin.from("regular_enrollments").insert({ ...row, ref_code: ref }).select("id, ref_code, starts_on").single();
  if (r.error?.code === "23505" && ref) r = await admin.from("regular_enrollments").insert(row).select("id, ref_code, starts_on").single();
  if (r.error || !r.data) { const e = regularsDbError(r.error?.message); return { ok: false, status: e.status, code: e.code, message: e.message }; }
  return { ok: true, id: r.data.id as string, ref_code: r.data.ref_code as string, amount_inr: j.amount_inr, starts_on: (r.data.starts_on as string | null) ?? null };
}
