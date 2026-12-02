import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import { getAdminSupabase } from "./admin";
import { ARTIST_FIELDS, findArtists } from "./artists";
import { isArtistCode, type Artist } from "./artist-core";
import {
  artistEarningsEstimate, earningsByStudio, overviewCounts, pastTurnout, registrationsFromDays, topSongs, weeklyShare,
  type ArtistWorkshop, type BookingDay, type WorkshopMoney,
} from "./artist-dashboard";
import { upcomingFill } from "./analytics";
import { testBookingsAllowed } from "./bookings";
import type { ArtistContacts } from "./artist-accounts";

// Artist dashboard and studios browsing artists (part E), on the server. Artists read only public workshop fields plus
// what artist_workshop_money() and artist_workshop_attendees() give them (migration 0027).

const WORKSHOP_FIELDS = "id, title, song, choreographer_name, created_at, starts_at, duration_minutes, price_inr, capacity, seats_filled, status, is_sample, poster_url, studio:studios(name, slug), hall:studio_halls(name)";

/** Workshops linked to this artist at any studio (as row security lets them see: the live ones), soonest first. */
export async function getArtistWorkshops(db: SupabaseClient, artistId: string): Promise<ArtistWorkshop[]> {
  const { data, error } = await db.from("workshops").select(WORKSHOP_FIELDS).eq("choreographer_id", artistId).order("starts_at").limit(500);
  if (error) return [];
  const rows = (data ?? []) as unknown as Omit<ArtistWorkshop, "interested">[];
  const { data: stats } = rows.length ? await db.from("workshop_stats").select("workshop_id, interested").in("workshop_id", rows.map((w) => w.id)) : { data: [] };
  const interest = new Map((stats ?? []).map((s) => [s.workshop_id as string, s.interested as number]));
  return rows.map((w) => ({ ...w, interested: interest.get(w.id) ?? 0 }));
}

/** The artist's bookings as daily totals per workshop (artist_booking_days, migration 0028); [] before it's run. */
export async function getBookingDays(db: SupabaseClient): Promise<BookingDay[]> {
  const { data, error } = await db.rpc("artist_booking_days");
  return error ? [] : ((data ?? []) as BookingDay[]);
}

/** Overview numbers, the estimated earnings share and the chart data for the signed-in artist. */
export async function getArtistOverview(db: SupabaseClient, artistId: string) {
  const [workshops, { data: money }, pendingRequests, days] = await Promise.all([
    getArtistWorkshops(db, artistId),
    db.rpc("artist_workshop_money"),
    db.from("artist_requests").select("id", { count: "exact", head: true }).eq("choreographer_id", artistId).eq("status", "pending").gt("starts_at", new Date().toISOString()),
    getBookingDays(db),
  ]);
  const m = (money ?? []) as WorkshopMoney[];
  const counts = overviewCounts(workshops, pendingRequests.count ?? 0);
  const estimate = artistEarningsEstimate(m, workshops, testBookingsAllowed);
  const charts = {
    // Upcoming fill, labelled by song (the artist is the same on every row).
    upcoming: upcomingFill(workshops.map((w) => ({ ...w, choreographer_name: w.song || w.title }))),
    weekly: weeklyShare(days, m, testBookingsAllowed),
    byStudio: earningsByStudio(m, workshops, testBookingsAllowed),
    turnout: pastTurnout(workshops),
    topSongs: topSongs(workshops),
  };
  return { workshops, counts, estimate, charts };
}

/** Cumulative registrations for one of the artist's workshops. */
export async function getWorkshopRegistrations(db: SupabaseClient, w: Pick<ArtistWorkshop, "id" | "starts_at" | "created_at">) {
  return registrationsFromDays(await getBookingDays(db), w);
}

/** Names and check-in ticks for one of the artist's workshops, or null when it isn't theirs. */
export async function getArtistAttendees(db: SupabaseClient, workshopId: string): Promise<{ name: string; checked_in: boolean }[] | null> {
  const { data, error } = await db.rpc("artist_workshop_attendees", { p_workshop: workshopId });
  return error ? null : ((data ?? []) as { name: string; checked_in: boolean }[]);
}

export type BrowseArtist = Artist & { workshops: number; atThisStudio: number; whatsapp: string | null; phone: string | null };

/**
 * Artists for the studio's Artists tab: a search by name, @handle or cueD ID, or everyone (approved first, then listed).
 * Suspended artists never show. With workshop counts on cueD and at this studio.
 */
export async function browseArtists(db: SupabaseClient, studioId: string, q: string): Promise<BrowseArtist[]> {
  let list: Artist[];
  if (q.trim()) list = await findArtists(q, db);
  else {
    const reader = getAdminSupabase() ?? db;
    const { data } = await reader.from("choreographers").select(ARTIST_FIELDS).in("status", ["approved", "listed"]).order("name").limit(300);
    list = (data ?? []) as Artist[];
  }
  list = [...list].sort((a, b) => (a.status === "approved" ? 0 : 1) - (b.status === "approved" ? 0 : 1) || (q.trim() ? 0 : a.name.localeCompare(b.name)));
  const ids = list.map((a) => a.id);
  if (!ids.length) return [];
  const [{ data: ws }, { data: contacts }] = await Promise.all([
    db.from("workshops").select("choreographer_id, studio_id").in("choreographer_id", ids).eq("status", "approved").limit(20000),
    db.from("artist_contacts").select("choreographer_id, phone, whatsapp").in("choreographer_id", ids),
  ]);
  const total = new Map<string, number>(), here = new Map<string, number>();
  for (const w of ws ?? []) {
    const id = w.choreographer_id as string;
    total.set(id, (total.get(id) ?? 0) + 1);
    if (w.studio_id === studioId) here.set(id, (here.get(id) ?? 0) + 1);
  }
  const c = new Map((contacts ?? []).map((x) => [x.choreographer_id as string, x as { phone: string | null; whatsapp: string | null }]));
  return list.map((a) => ({ ...a, workshops: total.get(a.id) ?? 0, atThisStudio: here.get(a.id) ?? 0, phone: c.get(a.id)?.phone ?? null, whatsapp: c.get(a.id)?.whatsapp ?? null }));
}

/** Studios see phone, WhatsApp, bio, showreel and experience; the artist's email stays with the cueD team. */
export type ArtistProfileForStudio = {
  artist: Artist; contacts: Omit<ArtistContacts, "email"> | null;
  recent: { id: string; song: string | null; title: string; starts_at: string; seats_filled: number; capacity: number | null; studio: { name: string; slug: string } | null }[];
};

/** One artist's full profile for a studio login (by cueD ID). Null for unknown or suspended artists. */
export async function getArtistProfileForStudio(db: SupabaseClient, code: string): Promise<ArtistProfileForStudio | null> {
  if (!isArtistCode(code)) return null;
  const { data } = await db.from("choreographers").select(ARTIST_FIELDS).eq("code", code.trim().toUpperCase()).neq("status", "suspended").maybeSingle();
  if (!data) return null;
  const artist = data as Artist;
  const [{ data: c }, { data: recent }] = await Promise.all([
    db.from("artist_contacts").select("phone, whatsapp, bio, showreel_url, experience").eq("choreographer_id", artist.id).maybeSingle(),
    db.from("workshops").select("id, song, title, starts_at, seats_filled, capacity, studio:studios(name, slug)").eq("choreographer_id", artist.id).eq("status", "approved")
      .order("starts_at", { ascending: false }).limit(12),
  ]);
  return { artist, contacts: (c as Omit<ArtistContacts, "email"> | null) ?? null, recent: (recent ?? []) as unknown as ArtistProfileForStudio["recent"] };
}

/** Admin overview counts for artists, halls and requests (additive to GET /admin/overview). */
export async function getArtistVenueCounts() {
  const db = getAdminSupabase();
  if (!db) return null;
  const monthStart = new Date(Date.now() + 330 * 60_000);
  const since = new Date(Date.UTC(monthStart.getUTCFullYear(), monthStart.getUTCMonth(), 1) - 330 * 60_000).toISOString(); // 1st of this month, IST
  const head = { count: "exact" as const, head: true };
  const [approved, listed, pendingApps, halls, activeHalls, pendingReq, acceptedReq] = await Promise.all([
    db.from("choreographers").select("id", head).eq("status", "approved"),
    db.from("choreographers").select("id", head).eq("status", "listed"),
    db.from("artist_applications").select("id", head).eq("status", "pending"),
    db.from("studio_halls").select("id", head),
    db.from("studio_halls").select("id", head).eq("active", true),
    db.from("artist_requests").select("id", head).eq("status", "pending").gt("starts_at", new Date().toISOString()),
    db.from("artist_requests").select("id", head).eq("status", "accepted").gte("responded_at", since),
  ]);
  return {
    artists: { approved: approved.count ?? 0, listed: listed.count ?? 0, pending_applications: pendingApps.count ?? 0 },
    halls: { total: halls.count ?? 0, active: activeHalls.count ?? 0 },
    requests: { pending: pendingReq.count ?? 0, accepted_this_month: acceptedReq.count ?? 0 },
  };
}

