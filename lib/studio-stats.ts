// Numbers for the studio dashboard's Overview tab. The pure functions here are unit-tested (studio-stats.test.ts);
// the queries run with the studio's own client, so row-level security keeps each studio to its own bookings.
import type { SupabaseClient } from "@supabase/supabase-js";
import { addDays, fmtShort, istDay } from "./format";

export type StatBooking = {
  amount_inr: number; status: string; source: string | null; created_at: string;
  checked_in_at: string | null; coupon_discount_inr: number | null;
};
export type DayPoint = { day: string; label: string; total: number; added: number };
export type SourceSplit = { web: number; android: number; ios: number };

export type WorkshopStats = {
  registrations: number;
  filled: number;
  capacity: number | null;
  fillPercent: number | null;
  paidInr: number;
  testCount: number;
  testInr: number;
  interested: number;
  checkedIn: number;
  couponUses: number;
  couponInr: number;
  timeline: DayPoint[];
  sources: SourceSplit;
};

/**
 * Cumulative registrations per Bengaluru day, from the day the workshop was published to the day it starts
 * (or today, if that's sooner). Days with no bookings repeat the running total so the line has no gaps.
 */
export function registrationTimeline(createdAts: string[], publishedAt: string | null, startsAt: string, now: Date = new Date()): DayPoint[] {
  const days = createdAts.map((c) => istDay(c)).sort();
  let first = publishedAt ? istDay(publishedAt) : days[0] ?? addDays(istDay(startsAt), -13);
  if (days[0] && days[0] < first) first = days[0];
  const today = istDay(now);
  let last = istDay(startsAt) < today ? istDay(startsAt) : today;
  if (days.length && days[days.length - 1] > last) last = days[days.length - 1];
  if (last < first) last = first;
  const perDay = new Map<string, number>();
  for (const d of days) perDay.set(d, (perDay.get(d) ?? 0) + 1);
  const out: DayPoint[] = [];
  let total = 0;
  // Long-running listings: cap at 120 days so the chart stays readable (older bookings fold into the first point).
  let day = last;
  for (let i = 0; i < 119 && day > first; i++) day = addDays(day, -1);
  for (const d of days) if (d < day) total++;
  for (; day <= last; day = addDays(day, 1)) {
    const added = perDay.get(day) ?? 0;
    total += added;
    out.push({ day, label: fmtShort(day), total, added });
  }
  return out;
}

/** Tiles and charts for one workshop, from its confirmed (paid or test) bookings. */
export function workshopStats(
  w: { starts_at: string; seats_filled: number; capacity: number | null; interested: number },
  bookings: StatBooking[],
  publishedAt: string | null,
  now: Date = new Date(),
): WorkshopStats {
  const paid = bookings.filter((b) => b.status === "paid");
  const test = bookings.filter((b) => b.status === "test");
  const withCode = bookings.filter((b) => (b.coupon_discount_inr ?? 0) > 0);
  const sources: SourceSplit = { web: 0, android: 0, ios: 0 };
  for (const b of bookings) {
    const k = (b.source ?? "web") as keyof SourceSplit;
    sources[k in sources ? k : "web"]++;
  }
  return {
    registrations: bookings.length,
    filled: w.seats_filled,
    capacity: w.capacity,
    fillPercent: w.capacity ? Math.min(100, Math.round((w.seats_filled / w.capacity) * 100)) : null,
    paidInr: paid.reduce((n, b) => n + b.amount_inr, 0),
    testCount: test.length,
    testInr: test.reduce((n, b) => n + b.amount_inr, 0),
    interested: w.interested,
    checkedIn: bookings.filter((b) => b.checked_in_at).length,
    couponUses: withCode.length,
    couponInr: withCode.reduce((n, b) => n + (b.coupon_discount_inr ?? 0), 0),
    timeline: registrationTimeline(bookings.map((b) => b.created_at), publishedAt, w.starts_at, now),
    sources,
  };
}

/** Loads one workshop's bookings and publish date, then works out its stats. */
export async function getWorkshopStats(
  db: SupabaseClient,
  studioId: string,
  w: { id: string; starts_at: string; seats_filled: number; capacity: number | null; interested: number },
): Promise<WorkshopStats> {
  const [{ data: rows }, { data: meta }] = await Promise.all([
    db.from("bookings").select("amount_inr, status, source, created_at, checked_in_at, coupon_discount_inr")
      .eq("studio_id", studioId).eq("workshop_id", w.id).in("status", ["paid", "test"]).limit(5000),
    db.from("workshops").select("created_at").eq("id", w.id).eq("studio_id", studioId).maybeSingle(),
  ]);
  return workshopStats(w, (rows ?? []) as StatBooking[], (meta?.created_at as string | undefined) ?? null);
}

export type Registration = {
  id: string; name: string; age: number | null; phone: string; email: string; ticket_code: string | null;
  amount_inr: number; status: string; created_at: string; checked_in_at: string | null;
  coupon_discount_inr: number | null; coupon: { code: string } | null; source: string | null;
};

/** Confirmed registrations for one of this studio's workshops, newest first. */
export async function getRegistrations(db: SupabaseClient, studioId: string, workshopId: string): Promise<Registration[]> {
  const { data, error } = await db.from("bookings")
    .select("id, name, age, phone, email, ticket_code, amount_inr, status, created_at, checked_in_at, coupon_discount_inr, source, coupon:coupons(code)")
    .eq("studio_id", studioId).eq("workshop_id", workshopId).in("status", ["paid", "test"])
    .order("created_at", { ascending: false }).limit(2000);
  if (error) throw error;
  return (data ?? []) as unknown as Registration[];
}

/** Name, email, ticket code, or any 3+ digits of the phone number. */
export function matchesRegistration(r: Pick<Registration, "name" | "email" | "phone" | "ticket_code">, q: string): boolean {
  const s = q.trim().toLowerCase();
  if (!s) return true;
  const digits = s.replace(/\D/g, "");
  return r.name.toLowerCase().includes(s) || r.email.toLowerCase().includes(s) || (r.ticket_code ?? "").toLowerCase().includes(s.replace(/\s/g, "")) ||
    (digits.length >= 3 && r.phone.replace(/\D/g, "").includes(digits));
}

/** Confirmed registrations per workshop for this studio (for "View registrations (n)"). */
export async function registrationCounts(db: SupabaseClient, studioId: string, workshopIds: string[]): Promise<Map<string, number>> {
  const counts = new Map<string, number>();
  if (!workshopIds.length) return counts;
  const { data } = await db.from("bookings").select("workshop_id").eq("studio_id", studioId).in("workshop_id", workshopIds).in("status", ["paid", "test"]).limit(20000);
  for (const r of data ?? []) counts.set(r.workshop_id as string, (counts.get(r.workshop_id as string) ?? 0) + 1);
  return counts;
}
