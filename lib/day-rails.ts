import { addDays, istDay, weekStart } from "./format";

/** The three rows of "This week" on home: the weekdays together, then Saturday, then Sunday. */
export type WeekPart = "weekdays" | "sat" | "sun";

const PARTS: { part: WeekPart; title: string; from: number; to: number }[] = [
  { part: "weekdays", title: "Mon – Fri", from: 0, to: 4 }, // days after the week's Monday
  { part: "sat", title: "Saturday", from: 5, to: 5 },
  { part: "sun", title: "Sunday", from: 6, to: 6 },
];

export type WeekRow<T> = { part: WeekPart; title: string; first: string; last: string; today: boolean; items: T[] };

/**
 * Splits one week's workshops into Mon – Fri, Saturday and Sunday (by the day in India), leaving out empty rows.
 * `first`/`last` are the row's dates; `today` is true when today falls in it.
 */
export function weekRows<T extends { starts_at: string }>(list: T[], today: string): WeekRow<T>[] {
  if (!list.length) return [];
  const monday = weekStart(istDay(list[0].starts_at));
  return PARTS.map(({ part, title, from, to }) => {
    const first = addDays(monday, from), last = addDays(monday, to);
    const items = list.filter((w) => { const d = istDay(w.starts_at); return d >= first && d <= last; });
    return { part, title, first, last, today: today >= first && today <= last, items };
  }).filter((r) => r.items.length > 0);
}
