import { addDays, fmtShort, istDay, weekStart } from "./format";

/** `label` is formatted on the server so the client chart never re-formats dates (Node and browsers disagree, e.g. "Sept" vs "Sep"). */
export type RevenueWeek = { week: string; label: string; inr: number; bookings: number };

/** Short rupee amount for chart axes, Indian style and the same on server and browser: ₹900, ₹2.5k, ₹1.2L, ₹3Cr. */
export function shortINR(n: number): string {
  const f = (v: number, unit: string) => `₹${+v.toFixed(1)}${unit}`;
  if (n >= 1e7) return f(n / 1e7, "Cr");
  if (n >= 1e5) return f(n / 1e5, "L");
  if (n >= 1e3) return f(n / 1e3, "k");
  return `₹${n}`;
}

/**
 * Money paid to the studio per week (Monday-start, Bengaluru dates), oldest first, ending with this week.
 * Weeks with nothing booked are kept as zeros so the chart's time axis has no gaps.
 * Rows are paid bookings only (test bookings never count); the payment time is used, or the booking time when missing.
 */
export function weeklyRevenue(
  rows: { amount_inr: number; paid_at: string | null; created_at: string }[],
  now: Date = new Date(),
  weeks = 12,
): RevenueWeek[] {
  const last = weekStart(istDay(now));
  const out: RevenueWeek[] = Array.from({ length: weeks }, (_, i) => {
    const week = addDays(last, (i - weeks + 1) * 7);
    return { week, label: fmtShort(week), inr: 0, bookings: 0 };
  });
  const byWeek = new Map(out.map((w) => [w.week, w]));
  for (const r of rows) {
    const w = byWeek.get(weekStart(istDay(r.paid_at ?? r.created_at)));
    if (!w) continue;
    w.inr += r.amount_inr;
    w.bookings += 1;
  }
  return out;
}

/**
 * "Avg fill" everywhere (studio dashboard and admin): spots filled ÷ spots offered, across upcoming workshops
 * that have a capacity. Pass upcoming live workshops only. Null when none has a capacity.
 */
export function avgFillPercent(workshops: { seats_filled: number; capacity: number | null }[]): number | null {
  const withCap = workshops.filter((w) => w.capacity);
  const cap = withCap.reduce((n, w) => n + (w.capacity as number), 0);
  if (!cap) return null;
  return Math.round((withCap.reduce((n, w) => n + Math.min(w.seats_filled, w.capacity as number), 0) / cap) * 100);
}

export type FillRow ={ id: string; when: string; name: string; title: string; filled: number; capacity: number | null };

/** Upcoming live workshops, soonest first, with spots filled against capacity. */
export function upcomingFill(
  workshops: { id: string; starts_at: string; status?: string; choreographer_name: string; title: string; seats_filled: number; capacity: number | null }[],
  now: Date = new Date(),
  limit = 8,
): FillRow[] {
  return workshops
    .filter((w) => w.status === "approved" && Date.parse(w.starts_at) > now.getTime())
    .sort((a, b) => Date.parse(a.starts_at) - Date.parse(b.starts_at))
    .slice(0, limit)
    .map((w) => ({ id: w.id, when: w.starts_at, name: w.choreographer_name, title: w.title, filled: w.seats_filled, capacity: w.capacity }));
}

/** First day of the oldest week `weeklyRevenue` shows, as a UTC instant, for the database filter (one spare day for the IST offset). */
export function revenueWindowStart(now: Date = new Date(), weeks = 12): string {
  return new Date(Date.parse(addDays(weekStart(istDay(now)), -(weeks - 1) * 7 - 1) + "T00:00:00Z")).toISOString();
}
