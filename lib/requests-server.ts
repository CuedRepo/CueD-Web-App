import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import { getAdminSupabase } from "./admin";
import { supabaseConfigured } from "./supabase";
import { getStudios } from "./data";
import { hallBusy, listActiveHallsAll } from "./halls";
import { matchesStudio, byName } from "./studio-search";
import { addDays } from "./format";
import { freeWindows, type DayWindows } from "./venues";
import { SAMPLE_ARTISTS, SAMPLE_HALLS, SAMPLE_STUDIOS, sampleRequests } from "./sample-data";
import { effectiveStatus, parseRequestInput, requestDbError, type ArtistRequest, type RequestStatus } from "./requests";
import type { Studio, StudioHall } from "./types";
import type { Artist } from "./artist-core";

// Venues and workshop requests (part D) on the server. Reads go through the signed-in user's client, so row security
// (migration 0026) decides what each artist and studio sees; every change goes through the database functions.

export const REQUEST_FIELDS = "id, choreographer_id, studio_id, hall_id, starts_at, duration_minutes, song, suggested_price_inr, max_slots, note, status, studio_reply, workshop_id, created_at, responded_at";

export type VenueHall = StudioHall & { days: DayWindows[]; requested: { starts_at: string; duration_minutes: number }[] };
export type Venue = { studio: Studio; halls: VenueHall[] };

/**
 * Studios with active halls and each hall's free windows from `fromDay` for `days` days (what artists see), plus this
 * artist's own pending requests per hall (shown as "Requested"). `q` searches studio name, area and address.
 */
export async function listVenues(db: SupabaseClient | null, artistId: string | null, opts: { q?: string; fromDay: string; days: number }): Promise<Venue[]> {
  const days = Math.max(1, Math.min(opts.days, 28));
  const [studios, halls] = await Promise.all([supabaseConfigured ? getStudios() : Promise.resolve(SAMPLE_STUDIOS), listActiveHallsAll(db)]);
  const from = new Date(`${opts.fromDay}T00:00:00+05:30`).toISOString();
  const to = new Date(`${addDays(opts.fromDay, days)}T00:00:00+05:30`).toISOString();
  const [busy, mine] = await Promise.all([hallBusy(db, halls.map((h) => h.id), from, to), artistId ? listArtistRequests(db, artistId) : Promise.resolve([])]);
  const pending = mine.filter((r) => r.status === "pending");
  return studios
    .filter((s) => matchesStudio(s, opts.q ?? ""))
    .map((studio) => ({
      studio,
      halls: halls.filter((h) => h.studio_id === studio.id).map((h) => ({
        ...h,
        days: freeWindows(h, h.hours, [], busy.filter((b) => b.hall_id === h.id), opts.fromDay, days),
        requested: pending.filter((r) => r.hall_id === h.id).map((r) => ({ starts_at: r.starts_at, duration_minutes: r.duration_minutes })),
      })),
    }))
    .filter((v) => v.halls.length > 0)
    .sort((a, b) => byName(a.studio, b.studio));
}

export type RequestWithNames = ArtistRequest & { studio: { name: string; slug: string } | null; hall: { name: string } | null };

/** This artist's requests, newest start first, with the expired status worked out. */
export async function listArtistRequests(db: SupabaseClient | null, artistId: string): Promise<RequestWithNames[]> {
  if (!supabaseConfigured || !db) {
    return sampleRequests().filter((r) => r.choreographer_id === artistId).map((r) => ({
      ...r, status: effectiveStatus(r), studio: SAMPLE_STUDIOS.find((s) => s.id === r.studio_id) ?? null, hall: SAMPLE_HALLS.find((h) => h.id === r.hall_id) ?? null,
    }));
  }
  const { data, error } = await db.from("artist_requests").select(`${REQUEST_FIELDS}, studio:studios(name, slug), hall:studio_halls(name)`)
    .eq("choreographer_id", artistId).order("starts_at", { ascending: false }).limit(200);
  if (error) return [];
  return ((data ?? []) as unknown as RequestWithNames[]).map((r) => ({ ...r, status: effectiveStatus(r) }));
}

export type StudioRequest = ArtistRequest & {
  artist: Pick<Artist, "id" | "code" | "name" | "instagram" | "photo_url"> | null;
  hall: { name: string } | null;
  contacts: { phone: string | null; whatsapp: string | null } | null;
};

/** Requests to this studio: pending (soonest first), then ones answered or ended in the last 30 days. */
export async function listStudioRequests(db: SupabaseClient | null, studioId: string): Promise<{ pending: StudioRequest[]; answered: StudioRequest[] }> {
  let rows: StudioRequest[];
  if (!supabaseConfigured || !db) {
    rows = sampleRequests().filter((r) => r.studio_id === studioId).map((r) => {
      const a = SAMPLE_ARTISTS.find((x) => x.id === r.choreographer_id) ?? null;
      return { ...r, artist: a, hall: SAMPLE_HALLS.find((h) => h.id === r.hall_id) ?? null, contacts: a ? { phone: a.phone ?? null, whatsapp: null } : null };
    });
  } else {
    const since = new Date(Date.now() - 30 * 86_400_000).toISOString();
    const { data, error } = await db.from("artist_requests")
      .select(`${REQUEST_FIELDS}, artist:choreographers(id, code, name, instagram, photo_url), hall:studio_halls(name)`)
      .eq("studio_id", studioId).or(`status.eq.pending,responded_at.gte.${since},starts_at.gte.${since}`).order("starts_at").limit(300);
    if (error) return { pending: [], answered: [] };
    rows = (data ?? []) as unknown as StudioRequest[];
    const ids = [...new Set(rows.map((r) => r.choreographer_id))];
    const { data: c } = ids.length ? await db.from("artist_contacts").select("choreographer_id, phone, whatsapp").in("choreographer_id", ids) : { data: [] };
    const byId = new Map((c ?? []).map((x) => [x.choreographer_id as string, { phone: x.phone as string | null, whatsapp: x.whatsapp as string | null }]));
    rows = rows.map((r) => ({ ...r, contacts: byId.get(r.choreographer_id) ?? null }));
  }
  rows = rows.map((r) => ({ ...r, status: effectiveStatus(r) }));
  return {
    pending: rows.filter((r) => r.status === "pending").sort((a, b) => a.starts_at.localeCompare(b.starts_at)),
    answered: rows.filter((r) => r.status !== "pending").sort((a, b) => (b.responded_at ?? b.starts_at).localeCompare(a.responded_at ?? a.starts_at)),
  };
}

/** One request to this studio (for accepting it in the workshop form), or null. */
export async function getStudioRequest(db: SupabaseClient | null, studioId: string, id: string): Promise<StudioRequest | null> {
  if (!/^[0-9a-f-]{36}$/i.test(id)) return null;
  const { pending, answered } = await listStudioRequests(db, studioId);
  return [...pending, ...answered].find((r) => r.id === id) ?? null;
}

/** Pending requests waiting for this studio (the badge on the Requests tab). */
export async function pendingRequestCount(db: SupabaseClient | null, studioId: string): Promise<number> {
  if (!supabaseConfigured || !db) return sampleRequests().filter((r) => r.studio_id === studioId && effectiveStatus(r) === "pending").length;
  const { count, error } = await db.from("artist_requests").select("id", { count: "exact", head: true })
    .eq("studio_id", studioId).eq("status", "pending").gt("starts_at", new Date().toISOString());
  return error ? 0 : count ?? 0;
}

/** Sends a request as the signed-in artist (send_artist_request checks everything). */
export async function sendRequest(db: SupabaseClient, raw: Record<string, unknown>): Promise<{ id: string } | { error: string }> {
  const parsed = parseRequestInput(raw);
  if ("error" in parsed) return parsed;
  const d = parsed.data;
  const { data, error } = await db.rpc("send_artist_request", {
    p_hall: d.hall_id, p_starts_at: d.starts_at, p_duration: d.duration_minutes, p_song: d.song, p_price: d.suggested_price_inr, p_max_slots: d.max_slots, p_note: d.note,
  });
  return error ? { error: requestDbError(error.message) } : { id: String(data) };
}

export async function withdrawRequest(db: SupabaseClient, id: string): Promise<{ ok: true } | { error: string }> {
  const { error } = await db.rpc("withdraw_artist_request", { p_request: id });
  return error ? { error: requestDbError(error.message) } : { ok: true };
}

export async function declineRequest(db: SupabaseClient, id: string, reply: string): Promise<{ ok: true } | { error: string }> {
  if (!reply.trim()) return { error: "Add a short reason." };
  const { error } = await db.rpc("decline_artist_request", { p_request: id, p_reply: reply.trim().slice(0, 300) });
  return error ? { error: requestDbError(error.message) } : { ok: true };
}

export async function acceptRequest(db: SupabaseClient, id: string, workshopId: string): Promise<{ ok: true } | { error: string }> {
  const { error } = await db.rpc("accept_artist_request", { p_request: id, p_workshop: workshopId });
  return error ? { error: requestDbError(error.message) } : { ok: true };
}

export type AdminRequest = ArtistRequest & { artist: { name: string; code: string } | null; studio: { name: string } | null; hall: { name: string } | null };

/** Every request for the admin (read-only), newest first, optionally one status or one studio. */
export async function listRequestsForAdmin(filter: { status?: RequestStatus | ""; studioId?: string } = {}): Promise<AdminRequest[]> {
  const db = getAdminSupabase();
  if (!db) return [];
  let q = db.from("artist_requests").select(`${REQUEST_FIELDS}, artist:choreographers(name, code), studio:studios(name), hall:studio_halls(name)`)
    .order("created_at", { ascending: false }).limit(300);
  if (filter.studioId) q = q.eq("studio_id", filter.studioId);
  const { data, error } = await q;
  if (error) return [];
  const rows = ((data ?? []) as unknown as AdminRequest[]).map((r) => ({ ...r, status: effectiveStatus(r) }));
  return filter.status ? rows.filter((r) => r.status === filter.status) : rows;
}
