import { addDays, istDay } from "@/lib/format";

/** Title for one day's row in "This week": Today, Tomorrow, or the weekday's full name (e.g. Saturday). */
export function dayTitle(day: string, today: string): string {
  if (day === today) return "Today";
  if (day === addDays(today, 1)) return "Tomorrow";
  return new Date(day + "T12:00:00Z").toLocaleDateString("en-IN", { timeZone: "UTC", weekday: "long" });
}

/** Splits workshops into one group per day (IST), earliest day first. */
export function byDay<T extends { starts_at: string }>(list: T[]): [string, T[]][] {
  const days = new Map<string, T[]>();
  for (const w of list) {
    const d = istDay(w.starts_at);
    days.set(d, [...(days.get(d) ?? []), w]);
  }
  return [...days.entries()].sort(([a], [b]) => a.localeCompare(b));
}
