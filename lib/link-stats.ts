import "server-only";
import { getAdminSupabase } from "./admin";
import type { LinkEventKind } from "./link-source";

export type LinkRow = { source: string; campaign: string | null; visit: number; book_click: number; booking_started: number; booking_done: number };
type Event = { kind: LinkEventKind; source: string; campaign: string | null };

/** Adds up events per source and campaign, most visits first. Rows with no visit (direct) still show their Book taps. */
export function tallyLinks(events: Event[]): LinkRow[] {
  const rows = new Map<string, LinkRow>();
  for (const e of events) {
    const k = `${e.source}|${e.campaign ?? ""}`;
    const r = rows.get(k) ?? { source: e.source, campaign: e.campaign, visit: 0, book_click: 0, booking_started: 0, booking_done: 0 };
    r[e.kind]++;
    rows.set(k, r);
  }
  return [...rows.values()].sort((a, b) => b.visit - a.visit || b.book_click + b.booking_started - (a.book_click + a.booking_started));
}

/** Link counts for the last `days` days, or null before migration 0052 is run. */
export async function getLinkStats(days = 30): Promise<LinkRow[] | null> {
  const db = getAdminSupabase();
  if (!db) return null;
  const since = new Date(Date.now() - days * 864e5).toISOString();
  const { data, error } = await db.from("link_events").select("kind, source, campaign").gte("at", since).order("at", { ascending: false }).limit(50000);
  if (error) return null;
  return tallyLinks((data ?? []) as Event[]);
}
