// Regulars (migration 0038): weekly classes dancers join by paying the studio directly. Pure helpers shared by the
// dashboard form, the API and the Join sheet, so the browser and the server apply the same rules as the database.

import { isMediaOfKind, isOwnMedia } from "./media";
import { addDays, istDay } from "./format";
import { WEEKDAYS, fmtClock, fromMinutes, toMinutes, weekdayOf } from "./venues";

export const REGULAR_LEVELS = ["Beginner", "Intermediate", "Advanced", "Open level"] as const;
export const AGE_GROUPS = { adults: "Adults", teens: "Teens", kids: "Kids", all: "All ages" } as const;
export const REGULAR_STATUSES = ["active", "full", "paused"] as const;
export const PLANS = ["trial", "monthly", "dropin", "pack"] as const;
export const REGULAR_MAX = 40;
export const SLOT_MAX = 14;

export type RegularLevel = (typeof REGULAR_LEVELS)[number];
export type AgeGroup = keyof typeof AGE_GROUPS;
export type RegularStatus = (typeof REGULAR_STATUSES)[number];
export type Plan = (typeof PLANS)[number];

/** A weekly time: weekday 0 = Monday, "HH:MM" Bengaluru time. */
export type RegularSlot = { weekday: number; starts: string; duration_minutes: number };

export type RegularClassInput = {
  title: string;
  style: string;
  level: RegularLevel;
  age_group: AgeGroup;
  teacher_id: string | null;
  teacher_name: string | null;
  hall_id: string | null;
  description: string | null;
  capacity: number | null;
  price_monthly_inr: number;
  price_dropin_inr: number | null;
  trial_price_inr: number | null;
  pack_classes: number | null;
  pack_price_inr: number | null;
  starts_on: string | null;
  ends_on: string | null;
  status: RegularStatus;
};

export type RegularClass = RegularClassInput & { id: string; studio_id: string; sort: number; slots: RegularSlot[] };

export type PaymentInfo = {
  payee_name: string | null;
  upi_id: string | null;
  qr_url: string | null;
  bank_account_name: string | null;
  bank_account_no: string | null;
  bank_ifsc: string | null;
};

export type JoinInput = { class_id: string; plan: Plan; name: string; phone: string; email: string | null; utr: string | null };

const str = (v: unknown) => (v == null ? "" : String(v).trim());
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const DATE = /^\d{4}-\d{2}-\d{2}$/;

/** "" -> null, "1,200" -> 1200, anything else that isn't a whole number in range -> NaN. */
function rupees(v: unknown, max: number): number | null {
  const s = str(v).replace(/[₹,\s]/g, "");
  if (!s) return null;
  if (!/^\d+$/.test(s)) return NaN;
  const n = Number(s);
  return n <= max ? n : NaN;
}

function optId(v: unknown): string | null | false {
  const s = str(v);
  if (!s) return null;
  return UUID.test(s) ? s.toLowerCase() : false;
}

/**
 * Validates a class from the dashboard form or the API. `partial` allows updates of only some fields (PATCH).
 * Teacher and hall ownership is checked by the database (regular_classes_rules, 0038).
 */
export function parseRegularClass(raw: Record<string, unknown>, opts: { partial?: boolean } = {}): { data: Partial<RegularClassInput> } | { error: string } {
  const out: Partial<RegularClassInput> = {};
  const has = (k: string) => raw[k] !== undefined;
  const need = (k: string) => !opts.partial || has(k);

  if (need("title")) {
    const t = str(raw.title).replace(/\s+/g, " ");
    if (!t) return { error: "Give the class a name, like Hip-hop Foundations." };
    if (t.length > 80) return { error: "Keep the class name under 80 characters." };
    out.title = t;
  }
  if (need("style")) {
    const s = str(raw.style).replace(/\s+/g, " ");
    if (!s) return { error: "Pick a dance style." };
    if (s.length > 40) return { error: "Keep the style under 40 characters." };
    out.style = s;
  }
  if (need("level")) {
    const l = str(raw.level) || "Open level";
    if (!(REGULAR_LEVELS as readonly string[]).includes(l)) return { error: "Pick a level: Beginner, Intermediate, Advanced or Open level." };
    out.level = l as RegularLevel;
  }
  if (need("age_group")) {
    const a = str(raw.age_group).toLowerCase() || "adults";
    if (!(a in AGE_GROUPS)) return { error: "Pick who the class is for: adults, teens, kids or all ages." };
    out.age_group = a as AgeGroup;
  }
  for (const k of ["teacher_id", "hall_id"] as const) {
    if (!has(k)) { if (!opts.partial) out[k] = null; continue; }
    const id = optId(raw[k]);
    if (id === false) return { error: k === "teacher_id" ? "Pick the teacher again." : "Pick the hall again." };
    out[k] = id;
  }
  if (has("teacher_name") || !opts.partial) {
    const n = str(raw.teacher_name).replace(/\s+/g, " ");
    if (n.length > 80) return { error: "Keep the teacher's name under 80 characters." };
    out.teacher_name = n || null;
  }
  if (has("description") || !opts.partial) {
    const d = str(raw.description);
    if (d.length > 600) return { error: "Keep the description under 600 characters." };
    out.description = d || null;
  }
  if (has("capacity") || !opts.partial) {
    const c = rupees(raw.capacity, 500);
    if (Number.isNaN(c) || c === 0) return { error: "Spots per batch is a number from 1 to 500, or leave it empty." };
    out.capacity = c;
  }
  if (need("price_monthly_inr")) {
    const p = rupees(raw.price_monthly_inr, 100000);
    if (p == null || Number.isNaN(p)) return { error: "Add the monthly fee in rupees (0 if it's free)." };
    out.price_monthly_inr = p;
  }
  for (const k of ["price_dropin_inr", "trial_price_inr"] as const) {
    if (!has(k) && opts.partial) continue;
    const p = rupees(raw[k], 100000);
    if (Number.isNaN(p)) return { error: k === "price_dropin_inr" ? "The drop-in price is a whole number of rupees." : "The trial price is a whole number of rupees (0 for a free trial)." };
    out[k] = p;
  }
  if (has("pack_classes") || has("pack_price_inr") || !opts.partial) {
    const n = rupees(raw.pack_classes, 100), p = rupees(raw.pack_price_inr, 500000);
    if (Number.isNaN(n) || Number.isNaN(p) || (n == null) !== (p == null) || (n != null && n < 2)) {
      return { error: "For a class pack, give both the number of classes (2 or more) and its price, or leave both empty." };
    }
    out.pack_classes = n; out.pack_price_inr = p;
  }
  if (has("starts_on") || has("ends_on") || !opts.partial) {
    const s = str(raw.starts_on), e = str(raw.ends_on);
    if ((s && !DATE.test(s)) || (e && !DATE.test(e))) return { error: "Batch dates must be real dates." };
    if (s && e && e < s) return { error: "The batch can't end before it starts." };
    out.starts_on = s || null; out.ends_on = e || null;
  }
  if (need("status")) {
    const st = str(raw.status) || "active";
    if (!(REGULAR_STATUSES as readonly string[]).includes(st)) return { error: "Status is active, full or paused." };
    out.status = st as RegularStatus;
  }
  return { data: out };
}

/** Validates a class's weekly times: 15-minute steps, 30 min to 4 h, same day, at most 14, none overlapping. */
export function parseSlots(raw: unknown): { data: RegularSlot[] } | { error: string } {
  if (!Array.isArray(raw)) return { error: "Send the time slots as a list." };
  if (raw.length === 0) return { error: "Add at least one weekly time." };
  if (raw.length > SLOT_MAX) return { error: `Up to ${SLOT_MAX} time slots a class.` };
  const out: RegularSlot[] = [];
  for (const r of raw as Record<string, unknown>[]) {
    const weekday = Number(r?.weekday);
    const start = toMinutes(str(r?.starts));
    const len = Number(r?.duration_minutes);
    if (!Number.isInteger(weekday) || weekday < 0 || weekday > 6) return { error: "Pick a day for each time slot." };
    if (start == null || start % 15 !== 0) return { error: "Start times go in 15-minute steps, like 7:00 or 7:15." };
    if (!Number.isInteger(len) || len < 30 || len > 240 || len % 15 !== 0) return { error: "A class lasts 30 minutes to 4 hours, in 15-minute steps." };
    if (start + len > 24 * 60) return { error: "A class has to end the same day." };
    out.push({ weekday, starts: fromMinutes(start), duration_minutes: len });
  }
  out.sort((a, b) => a.weekday - b.weekday || a.starts.localeCompare(b.starts));
  for (let i = 1; i < out.length; i++) {
    const a = out[i - 1], b = out[i];
    if (a.weekday === b.weekday && (toMinutes(a.starts) ?? 0) + a.duration_minutes > (toMinutes(b.starts) ?? 0)) {
      return { error: `Two times on ${WEEKDAYS[a.weekday]} overlap.` };
    }
  }
  return { data: out };
}

/**
 * Times in `slots` that use the same hall as another of the studio's (not paused) classes. A class with no hall
 * clashes with every hall, as in hall_busy(). For the form's warning; the studio may still save.
 */
export function slotClashes(
  slots: RegularSlot[], hallId: string | null,
  others: (Pick<RegularClass, "id" | "title" | "hall_id" | "status" | "slots"> & Partial<Pick<RegularClass, "starts_on" | "ends_on">>)[],
  selfId?: string, dates?: { starts_on?: string | null; ends_on?: string | null },
): { slot: number; title: string }[] {
  const out: { slot: number; title: string }[] = [];
  slots.forEach((s, i) => {
    const s0 = toMinutes(s.starts) ?? 0, s1 = s0 + s.duration_minutes;
    for (const c of others) {
      if (c.id === selfId || c.status === "paused") continue;
      // Batches that don't run at the same time (e.g. this batch and the next one) never clash.
      if (dates && !datesOverlap(dates, c)) continue;
      if (hallId && c.hall_id && c.hall_id !== hallId) continue;
      if (c.slots.some((o) => o.weekday === s.weekday && (toMinutes(o.starts) ?? 0) < s1 && (toMinutes(o.starts) ?? 0) + o.duration_minutes > s0)) {
        out.push({ slot: i, title: c.title });
        break;
      }
    }
  });
  return out;
}

/** Whether two batch date ranges share a day. An empty start or end means open-ended on that side. */
export function datesOverlap(a: { starts_on?: string | null; ends_on?: string | null }, b: { starts_on?: string | null; ends_on?: string | null }): boolean {
  return (!a.starts_on || !b.ends_on || a.starts_on <= b.ends_on) && (!b.starts_on || !a.ends_on || b.starts_on <= a.ends_on);
}

/** A batch without a start date is taken to have run 4 weeks when working out the next one. */
const DEFAULT_BATCH_DAYS = 28;

/**
 * Dates for the next batch of a fixed-length class: it starts the day after this one ends (or today, if that has
 * passed) and runs as many days as this one did. Ongoing classes (no end date) have no next batch: they just continue.
 */
export function nextBatchDates(c: Pick<RegularClass, "starts_on" | "ends_on">, today: string): { starts_on: string; ends_on: string } | null {
  if (!c.ends_on) return null;
  const days = c.starts_on && c.starts_on <= c.ends_on
    ? Math.round((Date.parse(c.ends_on) - Date.parse(c.starts_on)) / 86_400_000) + 1
    : DEFAULT_BATCH_DAYS;
  const after = addDays(c.ends_on, 1);
  const start = after > today ? after : today;
  return { starts_on: start, ends_on: addDays(start, days - 1) };
}

/** Days until a fixed batch ends (0 = ends today, negative = already ended), or null for an ongoing class. */
export function batchEndsIn(c: Pick<RegularClass, "ends_on">, today: string): number | null {
  if (!c.ends_on) return null;
  return Math.round((Date.parse(c.ends_on) - Date.parse(today)) / 86_400_000);
}

/** How soon before a batch ends the dashboard suggests running the next one. */
export const ENDING_SOON_DAYS = 7;

const UPI = /^[A-Za-z0-9._-]{2,}@[A-Za-z][A-Za-z0-9]{1,}$/;
const IFSC = /^[A-Z]{4}0[A-Z0-9]{6}$/;

/** Validates payment details. The QR must be an upload in this studio's folder (the admin may use any). */
export function parsePaymentInfo(raw: Record<string, unknown>, opts: { studioId: string; admin?: boolean }): { data: PaymentInfo } | { error: string } {
  const payee = str(raw.payee_name).replace(/\s+/g, " ");
  const upi = str(raw.upi_id).replace(/\s+/g, "");
  const qr = str(raw.qr_url);
  const accName = str(raw.bank_account_name).replace(/\s+/g, " ");
  const acc = str(raw.bank_account_no).replace(/[\s-]/g, "");
  const acc2 = raw.bank_account_no_confirm === undefined ? acc : str(raw.bank_account_no_confirm).replace(/[\s-]/g, "");
  const ifsc = str(raw.bank_ifsc).toUpperCase();
  if (payee.length > 80) return { error: "Keep the name under 80 characters." };
  if (upi && (upi.length > 100 || !UPI.test(upi))) return { error: "A UPI ID looks like name@bank, e.g. dnadance@okhdfcbank." };
  if (qr && !(isOwnMedia(qr, opts.studioId, opts.admin) && isMediaOfKind(qr, "photo"))) return { error: "Upload the QR again: that file isn't one of your studio's uploads." };
  if (accName.length > 100) return { error: "Keep the account holder's name under 100 characters." };
  if (acc && !/^\d{6,20}$/.test(acc)) return { error: "The account number is 6 to 20 digits." };
  if (acc !== acc2) return { error: "The two account numbers don't match." };
  if (ifsc && !IFSC.test(ifsc)) return { error: "IFSC is 11 characters, like HDFC0001234." };
  if ((acc || ifsc) && !(acc && ifsc)) return { error: "For bank transfers, give both the account number and the IFSC." };
  return { data: { payee_name: payee || null, upi_id: upi || null, qr_url: qr || null, bank_account_name: accName || null, bank_account_no: acc || null, bank_ifsc: ifsc || null } };
}

/** Whether a dancer can pay this studio: a UPI ID, a QR or a bank account. Without one, classes show "Enquire" only. */
export const canTakePayments = (p: PaymentInfo | null | undefined) => !!p && !!(p.upi_id || p.qr_url || p.bank_account_no);

/** "+91 98450-12345" -> "9845012345"; null when it isn't an Indian mobile number. */
export function cleanPhone(v: unknown): string | null {
  let d = str(v).replace(/\D/g, "");
  if (d.length === 12 && d.startsWith("91")) d = d.slice(2);
  else if (d.length === 11 && d.startsWith("0")) d = d.slice(1);
  return /^[6-9]\d{9}$/.test(d) ? d : null;
}

/** Validates the Join form: name + phone (no account), a plan the class offers, and the UTR when paying. */
export function parseJoin(raw: Record<string, unknown>, cls: Pick<RegularClassInput, "price_monthly_inr" | "price_dropin_inr" | "trial_price_inr" | "pack_classes" | "pack_price_inr">):
  { data: JoinInput & { amount_inr: number } } | { error: string } {
  const classId = str(raw.class_id);
  if (!UUID.test(classId)) return { error: "That class wasn't found." };
  const name = str(raw.name).replace(/\s+/g, " ");
  if (!name) return { error: "Add your name." };
  if (name.length > 80) return { error: "Keep your name under 80 characters." };
  const phone = cleanPhone(raw.phone);
  if (!phone) return { error: "Enter a 10-digit mobile number." };
  const email = str(raw.email).toLowerCase();
  if (email && (email.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email))) return { error: "That email doesn't look right." };
  const plan = planOptions(cls).find((p) => p.plan === str(raw.plan));
  if (!plan) return { error: "Pick one of this class's plans." };
  const utr = str(raw.utr).replace(/\s+/g, "");
  if (utr && !/^[A-Za-z0-9]{6,40}$/.test(utr)) return { error: "The UTR is the 12-digit reference in your UPI or bank app." };
  return { data: { class_id: classId.toLowerCase(), plan: plan.plan, name, phone, email: email || null, utr: utr || null, amount_inr: plan.amount_inr } };
}

/** The plans a class offers, in the order the Join sheet shows them. */
export function planOptions(c: Pick<RegularClassInput, "price_monthly_inr" | "price_dropin_inr" | "trial_price_inr" | "pack_classes" | "pack_price_inr">):
  { plan: Plan; label: string; amount_inr: number }[] {
  const out: { plan: Plan; label: string; amount_inr: number }[] = [];
  if (c.trial_price_inr != null) out.push({ plan: "trial", label: c.trial_price_inr === 0 ? "Free trial class" : "Trial class", amount_inr: c.trial_price_inr });
  out.push({ plan: "monthly", label: "Monthly", amount_inr: c.price_monthly_inr });
  if (c.price_dropin_inr != null) out.push({ plan: "dropin", label: "Drop-in (one class)", amount_inr: c.price_dropin_inr });
  if (c.pack_classes != null && c.pack_price_inr != null) out.push({ plan: "pack", label: `${c.pack_classes}-class pack`, amount_inr: c.pack_price_inr });
  return out;
}

/** The upi:// link that opens a UPI app with the payee, amount and note filled in. */
export function upiLink(p: { upi_id: string; payee_name?: string | null; amount_inr: number; note: string }): string {
  const q = new URLSearchParams({ pa: p.upi_id, pn: p.payee_name || p.upi_id, am: String(p.amount_inr), tn: p.note, cu: "INR" });
  return `upi://pay?${q.toString().replace(/\+/g, "%20")}`;
}

export const PLAN_LABEL: Record<Plan, string> = { trial: "Trial class", monthly: "Monthly", dropin: "Drop-in", pack: "Class pack" };

/**
 * The WhatsApp text a studio sends a dancer after deciding (pilot: cueD doesn't message dancers yet). Opens with the
 * reference so the dancer knows which request it is.
 */
export function decisionMessage(e: { name: string; ref_code: string; plan: Plan; amount_inr: number; status: string; studio_note: string | null },
  cls: string, studio: string): string {
  const first = e.name.split(" ")[0];
  if (e.status === "confirmed") {
    return e.amount_inr > 0
      ? `Hi ${first}, ${studio} here. We've received your ₹${e.amount_inr.toLocaleString("en-IN")} (${e.ref_code}). You're in for ${cls} (${PLAN_LABEL[e.plan]}). See you in class!`
      : `Hi ${first}, ${studio} here. Your trial for ${cls} is confirmed (${e.ref_code}). See you in class!`;
  }
  return `Hi ${first}, ${studio} here, about your request for ${cls} (${e.ref_code}). We couldn't confirm it: ${e.studio_note ?? "please get in touch"}.`;
}

/** wa.me link to a 10-digit Indian mobile, with a message. */
export const whatsappTo = (phone: string, text: string) => `https://wa.me/91${phone}?text=${encodeURIComponent(text)}`;

/** "Mon, Wed" from a class's slots. */
export const slotDays = (slots: RegularSlot[]) => [...new Set(slots.map((s) => s.weekday))].sort().map((d) => WEEKDAYS[d]).join(", ");

/** "Mon, Wed · 7 PM – 8 PM", or each time ("Mon 7 PM, Sat 10 AM") when they differ. */
export function classWhen(c: { slots: RegularSlot[] }): string {
  const [f] = c.slots;
  if (!f) return "";
  if (c.slots.every((s) => s.starts === f.starts && s.duration_minutes === f.duration_minutes)) {
    return `${slotDays(c.slots)} · ${fmtClock(f.starts)} – ${fmtClock((toMinutes(f.starts) ?? 0) + f.duration_minutes)}`;
  }
  return c.slots.map((s) => `${WEEKDAYS[s.weekday]} ${fmtClock(s.starts)}`).join(", ");
}

/**
 * The next class time after `now` within the batch dates, as { day: "YYYY-MM-DD", slot }, or null when there is
 * none in the next 8 weeks. Days and times are Bengaluru time.
 */
export function nextSession(c: Pick<RegularClass, "slots" | "starts_on" | "ends_on">, now = Date.now()): { day: string; slot: RegularSlot } | null {
  const today = istDay(new Date(now));
  const nowMin = Math.floor((now + 5.5 * 3600_000) % 86_400_000 / 60_000);
  const sorted = [...c.slots].sort((a, b) => a.starts.localeCompare(b.starts));
  for (let i = 0; i < 56; i++) {
    const day = addDays(today, i);
    if (c.starts_on && day < c.starts_on) continue;
    if (c.ends_on && day > c.ends_on) return null;
    const wd = weekdayOf(day);
    const slot = sorted.find((s) => s.weekday === wd && (i > 0 || (toMinutes(s.starts) ?? 0) > nowMin));
    if (slot) return { day, slot };
  }
  return null;
}

/** Plain words for the database's regulars rules (migration 0038). */
export function regularsDbError(message: string | undefined): { status: number; code: string; message: string } {
  const m = message ?? "";
  const rules: [string, number, string, string][] = [
    ["regular_limit", 409, "regular_limit", `A studio can have up to ${REGULAR_MAX} regular classes.`],
    ["regular_teacher", 400, "invalid_teacher", "Pick one of your own teachers."],
    ["regular_hall", 400, "invalid_hall", "Pick one of your own halls."],
    ["regular_slot_overlap", 400, "slots_overlap", "Two time slots of this class overlap."],
    ["regular_slot_limit", 400, "too_many_slots", `Up to ${SLOT_MAX} time slots a class.`],
    ["payment_qr_url", 400, "invalid_qr", "Upload the QR again: that file isn't one of your studio's uploads."],
    ["regular_closed", 409, "class_closed", "This class isn't taking new dancers right now."],
    ["regular_no_payment_info", 409, "no_payment_info", "This studio hasn't added payment details yet. Enquire on WhatsApp instead."],
    ["regular_rate_limit", 429, "rate_limited", "Too many requests from this number. Try again in an hour."],
    ["regular_already_decided", 409, "already_decided", "This request was already confirmed or rejected."],
    ["regular_reason_needed", 400, "reason_needed", "Say why you're rejecting: the dancer sees it."],
    ["regular_enrollments_class_id_fkey", 409, "has_requests", "This class has join requests, so it can't be deleted. Pause it instead."],
  ];
  const hit = rules.find(([k]) => m.includes(k));
  if (hit) return { status: hit[1], code: hit[2], message: hit[3] };
  if (m.includes("row-level security") || m.includes("not your")) return { status: 403, code: "forbidden", message: "That isn't one of your studio's classes." };
  if (m.includes("does not exist")) return { status: 503, code: "not_ready", message: "Regulars need migration 0038 first." };
  return { status: 500, code: "db_error", message: "Couldn't save. Try again." };
}
