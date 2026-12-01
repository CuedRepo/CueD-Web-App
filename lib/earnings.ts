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

/** Spots a studio sold outside cueD: its "spots filled" minus the bookings made on cueD, at the listed price. */
export type OfflineSpots = { workshop_id: string; artist: string; spots: number; price_inr: number };

/**
 * Estimated spots sold outside cueD, per workshop. Every confirmed cueD booking (paid or test) adds one to
 * seats_filled, so the rest were filled by hand. Sample listings and free workshops are left out.
 */
export function offlineSpots(
  workshops: { id: string; choreographer_name: string; seats_filled: number; price_inr: number | null; is_sample?: boolean }[],
  cueDBookings: Map<string, number>,
): OfflineSpots[] {
  return workshops
    .filter((w) => !w.is_sample && (w.price_inr ?? 0) > 0)
    .map((w) => ({ workshop_id: w.id, artist: w.choreographer_name, spots: Math.max(0, w.seats_filled - (cueDBookings.get(w.id) ?? 0)), price_inr: w.price_inr as number }))
    .filter((o) => o.spots > 0);
}

export type Earnings = {
  totalInr: number;
  /** Paid online. */
  onlineInr: number;
  /** Booked while online payment was off: the studio collects this at the door. */
  atStudioInr: number;
  /** Estimate for spots sold outside cueD (spots filled by hand × price). */
  offlineInr: number;
  offlineSpots: number;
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
export function splitEarnings(bookings: EarningBooking[], shareFor: (workshopId: string) => number, includeAtStudio: boolean, offline: OfflineSpots[] = []): Earnings {
  const counted = bookings.filter((b) => b.status === "paid" || (includeAtStudio && b.status === "test"));
  const perWorkshop = new Map<string, { inr: number; artist: string; n: number }>();
  let onlineInr = 0, atStudioInr = 0;
  for (const b of counted) {
    if (b.status === "paid") onlineInr += b.amount_inr; else atStudioInr += b.amount_inr;
    const w = perWorkshop.get(b.workshop_id) ?? { inr: 0, artist: b.artist, n: 0 };
    w.inr += b.amount_inr; w.n += 1;
    perWorkshop.set(b.workshop_id, w);
  }
  let offlineInr = 0, offlineCount = 0;
  for (const o of offline) {
    const inr = o.spots * o.price_inr;
    offlineInr += inr; offlineCount += o.spots;
    const w = perWorkshop.get(o.workshop_id) ?? { inr: 0, artist: o.artist, n: 0 };
    w.inr += inr; w.n += o.spots;
    perWorkshop.set(o.workshop_id, w);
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
  const totalInr = onlineInr + atStudioInr + offlineInr;
  return {
    totalInr, onlineInr, atStudioInr, offlineInr, offlineSpots: offlineCount, artistInr, studioInr: totalInr - artistInr,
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

/**
 * This studio's earnings split, for all its workshops or one (`workshopId`): cueD bookings (paid online, and pay at
 * studio while online payment is off) plus an estimate for spots sold outside cueD.
 */
export async function getStudioEarnings(db: SupabaseClient, studioId: string, includeAtStudio: boolean, workshopId?: string) {
  let bq = db.from("bookings").select("workshop_id, amount_inr, status, workshop:workshops!inner(choreographer_name)")
    .eq("studio_id", studioId).in("status", ["paid", "test"]).limit(20000);
  let wq = db.from("workshops").select("id, choreographer_name, seats_filled, price_inr, is_sample").eq("studio_id", studioId).limit(5000);
  if (workshopId) { bq = bq.eq("workshop_id", workshopId); wq = wq.eq("id", workshopId); }
  const [splits, { data }, { data: ws }] = await Promise.all([getSplits(db, studioId), bq, wq]);
  const all = ((data ?? []) as unknown as { workshop_id: string; amount_inr: number; status: string; workshop: { choreographer_name: string } }[]);
  // Every confirmed cueD booking (even ₹0 ones) took a spot; the rest of "spots filled" was sold outside cueD.
  const onCueD = new Map<string, number>();
  for (const r of all) onCueD.set(r.workshop_id, (onCueD.get(r.workshop_id) ?? 0) + 1);
  const rows = all.filter((r) => r.amount_inr > 0)
    .map((r) => ({ workshop_id: r.workshop_id, amount_inr: r.amount_inr, status: r.status, artist: r.workshop.choreographer_name }));
  const offline = offlineSpots((ws ?? []) as { id: string; choreographer_name: string; seats_filled: number; price_inr: number | null; is_sample: boolean }[], onCueD);
  const earnings = splitEarnings(rows, (id) => splits.overrides.get(id) ?? splits.defaultShare, includeAtStudio, offline);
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
