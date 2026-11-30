// Ordering and defaults for the dashboard's workshop pickers. Pure, so it is unit-tested.
import { istDay } from "./format";

type W = { id: string; starts_at: string; status?: string };

/** Workshop pickers: upcoming soonest first, then past ones newest first. */
export function pickerOrder<T extends W>(list: T[], now = Date.now()): T[] {
  const up = list.filter((w) => Date.parse(w.starts_at) > now).sort((a, b) => Date.parse(a.starts_at) - Date.parse(b.starts_at));
  const past = list.filter((w) => Date.parse(w.starts_at) <= now).sort((a, b) => Date.parse(b.starts_at) - Date.parse(a.starts_at));
  return [...up, ...past];
}

/** Today's workshop (Bengaluru date), else the next upcoming one, else the most recent. */
export function defaultWorkshop<T extends W>(list: T[], now = Date.now()): string | undefined {
  const today = istDay(new Date(now));
  const live = list.filter((w) => w.status === "approved" || w.status === undefined);
  return (
    live.find((w) => istDay(w.starts_at) === today) ??
    [...live].sort((a, b) => Date.parse(a.starts_at) - Date.parse(b.starts_at)).find((w) => Date.parse(w.starts_at) > now) ??
    [...list].sort((a, b) => Date.parse(b.starts_at) - Date.parse(a.starts_at)).find((w) => Date.parse(w.starts_at) <= now) ??
    list[0]
  )?.id;
}
