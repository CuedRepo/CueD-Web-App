// Artist vs studio earnings (migration 0020). The split is private to the studio and the site admin.
// Earnings are the workshop price the studio side receives (bookings.amount_inr, after any coupon); the dancer's
// convenience fee is never part of it. Pure functions are unit-tested in earnings.test.ts.
import type { SupabaseClient } from "@supabase/supabase-js";

/** cueD's default: 70% to the artist (or influencer), 30% to the studio. */
export const DEFAULT_ARTIST_SHARE = 70;

/** A whole percentage 0–100 from a form or JSON value; null for empty; false when it isn't one. */
export function parseSharePercent(v: unknown): number | null | false {
  const s = String(v ?? "").trim().replace(/%$/, "").trim();
  if (s === "") return null;
  const n = Number(s);
  return Number.isInteger(n) && n >= 0 && n <= 100 ? n : false;
}

export type EarningBooking = { workshop_id: string; amount_inr: number; status: string; artist: string };

export type Earnings = {
  totalInr: number;
  /** Paid online. */
  onlineInr: number;
  /** Booked while online payment was off: the studio collects this at the door. */
  atStudioInr: number;
  artistInr: number;
  studioInr: number;
  /** The overall artist share of the money above (differs from the default when workshops have their own split). */
  artistPercent: number | null;
  byArtist: { name: string; artistInr: number; totalInr: number; bookings: number }[];
};

/**
 * Splits confirmed bookings between artist and studio, workshop by workshop. `includeAtStudio` counts test bookings
 * (pay at studio) while the live site takes bookings without online payment; otherwise only paid bookings count.
 * Rounded per workshop, and the studio gets the remainder, so artist + studio always equals the total.
 */
export function splitEarnings(bookings: EarningBooking[], shareFor: (workshopId: string) => number, includeAtStudio: boolean): Earnings {
  const counted = bookings.filter((b) => b.status === "paid" || (includeAtStudio && b.status === "test"));
  const perWorkshop = new Map<string, { inr: number; artist: string; n: number }>();
  let onlineInr = 0, atStudioInr = 0;
  for (const b of counted) {
    if (b.status === "paid") onlineInr += b.amount_inr; else atStudioInr += b.amount_inr;
    const w = perWorkshop.get(b.workshop_id) ?? { inr: 0, artist: b.artist, n: 0 };
    w.inr += b.amount_inr; w.n += 1;
    perWorkshop.set(b.workshop_id, w);
  }
  let artistInr = 0;
  const artists = new Map<string, { artistInr: number; totalInr: number; bookings: number }>();
  for (const [id, w] of perWorkshop) {
    const share = Math.round((w.inr * shareFor(id)) / 100);
    artistInr += share;
    const a = artists.get(w.artist) ?? { artistInr: 0, totalInr: 0, bookings: 0 };
    a.artistInr += share; a.totalInr += w.inr; a.bookings += w.n;
    artists.set(w.artist, a);
  }
  const totalInr = onlineInr + atStudioInr;
  return {
    totalInr, onlineInr, atStudioInr, artistInr, studioInr: totalInr - artistInr,
    artistPercent: totalInr ? Math.round((artistInr / totalInr) * 100) : null,
    byArtist: [...artists.entries()].map(([name, a]) => ({ name, ...a })).sort((x, y) => y.artistInr - x.artistInr || x.name.localeCompare(y.name)),
  };
}

/** True when the error means migration 0020 hasn't been run yet (table missing). */
const missingTable = (e: { code?: string } | null) => e?.code === "42P01" || e?.code === "PGRST205";

/** The studio's default artist share, and each workshop's own split. Falls back to 70% before migration 0020. */
export async function getSplits(db: SupabaseClient, studioId: string): Promise<{ defaultShare: number; overrides: Map<string, number>; ready: boolean }> {
  const [st, ws] = await Promise.all([
    db.from("studio_settings").select("artist_share_percent").eq("studio_id", studioId).maybeSingle(),
    db.from("workshop_splits").select("workshop_id, artist_share_percent").eq("studio_id", studioId),
  ]);
  const ready = !missingTable(st.error) && !missingTable(ws.error);
  return {
    defaultShare: (st.data?.artist_share_percent as number | undefined) ?? DEFAULT_ARTIST_SHARE,
    overrides: new Map((ws.data ?? []).map((r) => [r.workshop_id as string, r.artist_share_percent as number])),
    ready,
  };
}

/** This studio's earnings split, for all its workshops or one (`workshopId`). */
export async function getStudioEarnings(db: SupabaseClient, studioId: string, includeAtStudio: boolean, workshopId?: string) {
  const splits = await getSplits(db, studioId);
  let q = db.from("bookings").select("workshop_id, amount_inr, status, workshop:workshops!inner(choreographer_name)")
    .eq("studio_id", studioId).in("status", ["paid", "test"]).gt("amount_inr", 0).limit(20000);
  if (workshopId) q = q.eq("workshop_id", workshopId);
  const { data } = await q;
  const rows = ((data ?? []) as unknown as { workshop_id: string; amount_inr: number; status: string; workshop: { choreographer_name: string } }[])
    .map((r) => ({ workshop_id: r.workshop_id, amount_inr: r.amount_inr, status: r.status, artist: r.workshop.choreographer_name }));
  const earnings = splitEarnings(rows, (id) => splits.overrides.get(id) ?? splits.defaultShare, includeAtStudio);
  return { ...earnings, defaultShare: splits.defaultShare, workshopShare: workshopId ? splits.overrides.get(workshopId) ?? null : null, ready: splits.ready };
}

/** Saves the studio's default artist share. Returns an error message, or null when saved. */
export async function saveDefaultShare(db: SupabaseClient, studioId: string, share: number): Promise<string | null> {
  const { error } = await db.from("studio_settings").upsert({ studio_id: studioId, artist_share_percent: share, updated_at: new Date().toISOString() }, { onConflict: "studio_id" });
  if (!error) return null;
  return missingTable(error) ? "Earnings split isn't set up yet (migration 0020)." : "Couldn't save the split. Try again.";
}

/** Sets one workshop's own artist share, or clears it (null) so the studio default applies. */
export async function saveWorkshopShare(db: SupabaseClient, studioId: string, workshopId: string, share: number | null): Promise<string | null> {
  const { error } = share == null
    ? await db.from("workshop_splits").delete().eq("workshop_id", workshopId).eq("studio_id", studioId)
    : await db.from("workshop_splits").upsert({ workshop_id: workshopId, studio_id: studioId, artist_share_percent: share, updated_at: new Date().toISOString() }, { onConflict: "workshop_id" });
  if (!error) return null;
  return missingTable(error) ? "Earnings split isn't set up yet (migration 0020)." : "Couldn't save the split. Try again.";
}
