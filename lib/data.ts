import { getSupabase } from "./supabase";
import { SAMPLE_PHOTOS, SAMPLE_STUDIOS, SAMPLE_TEACHERS, sampleWorkshops } from "./sample-data";
import type { Booking, Studio, StudioPhoto, Teacher, Workshop } from "./types";
import { getAdminSupabase } from "./admin";
import { razorpayConfigured } from "./razorpay";
import { cashfreeConfigured } from "./cashfree";
import { videoFields } from "./video";
import { LISTING_LOOKBACK_HOURS, listedForDancers, withBookingState } from "./booking-status";
import { ARTIST_PHOTO_NAMES, libraryPhoto, nameKey } from "./artist-photos";
import { allArtistChips, artistRow, artistSlug, slugPattern, teaches, type ArtistChip, type KnownArtist } from "./artist-pages";

/**
 * Whether dancers can book each workshop right now. Free and sample workshops always can; paid ones need
 * the payment gateway configured and the studio's payout account linked (or test bookings switched on).
 * Mirrors the check in lib/bookings.ts so the card never offers a booking the server will refuse.
 */
async function withBookingOpen(list: Workshop[]): Promise<Workshop[]> {
  const testOk = process.env.ALLOW_TEST_BOOKINGS === "true" || process.env.NODE_ENV !== "production";
  const gateway = process.env.PAYMENT_PROVIDER === "cashfree" ? cashfreeConfigured : razorpayConfigured;
  if (testOk) return list.map((w) => ({ ...w, booking_open: true }));
  let linked = new Set<string>();
  const db = gateway ? getAdminSupabase() : null;
  if (db) {
    const { data } = await db.from("studios").select("slug").not("payout_account_id", "is", null);
    linked = new Set((data ?? []).map((s) => s.slug as string));
  }
  return list.map((w) => ({ ...w, booking_open: w.is_sample || !w.price_inr || linked.has(w.studio.slug) }));
}

const BASE_WORKSHOP_FIELDS =
  "id, title, choreographer_name, starts_at, duration_minutes, price_inr, registration_url, song, video_url, capacity, seats_filled, is_sample, status, studio:studios!inner(slug, name, area, refund_policy_preset, refund_policy, phone, whatsapp)";
/** Columns added by migration 0019. */
export const MEDIA_FIELDS = "poster_url, artist_instagram";
/**
 * The linked artist's photo (artist directory, 0023): the card image when a workshop has no poster. Flattened by
 * statsOnly. `!choreographer_id` names the link: since 0040 workshops also link the collab artist to choreographers,
 * and an unnamed embed is ambiguous (PostgREST error PGRST201, which broke every workshop list).
 */
const ARTIST_PHOTO = "artist:choreographers!choreographer_id(photo_url)";
/** Set on listings copied from an unclaimed studio's own site (migration 0030). */
export const IMPORT_FIELDS = "external_source";
/** Where cards centre the poster, on its faces (migration 0034). */
const FOCUS_FIELDS = "poster_focus";
/** The second choreographer on a collab (migration 0040). */
export const COLLAB_FIELDS = "collab_name, collab_instagram";
const PRE_IMPORT_FIELDS = `${BASE_WORKSHOP_FIELDS}, ${MEDIA_FIELDS}, ${ARTIST_PHOTO}`;
const PRE_FOCUS_FIELDS = `${PRE_IMPORT_FIELDS}, ${IMPORT_FIELDS}`;
const PRE_COLLAB_FIELDS = `${PRE_FOCUS_FIELDS}, ${FOCUS_FIELDS}`;
const PRE_TIER_FIELDS = `${PRE_COLLAB_FIELDS}, ${COLLAB_FIELDS}`;
/** Early bird / phase prices (migration 0044, lib/price-tiers.ts). */
export const TIER_FIELDS = "price_tiers";
export const WORKSHOP_FIELDS = `${PRE_TIER_FIELDS}, ${TIER_FIELDS}`;

/**
 * Runs a workshops query with every public column. If the database is missing newer columns (code deployed
 * before migration 0044, 0040, 0034, 0030 or 0019 was run), it runs again without them instead of failing the page.
 */
export async function selectWorkshops<T>(run: (fields: string) => PromiseLike<{ data: T | null; error: { code?: string } | null }>) {
  let r = await run(WORKSHOP_FIELDS);
  for (const fields of [PRE_TIER_FIELDS, PRE_COLLAB_FIELDS, PRE_FOCUS_FIELDS, PRE_IMPORT_FIELDS, BASE_WORKSHOP_FIELDS]) {
    if (r.error?.code !== "42703") break;
    r = await run(fields);
  }
  return r;
}

type Row = Omit<Workshop, "interested" | "trending"> & { artist?: { photo_url: string | null } | null };

/** Flattens the embedded artist row into artist_photo_url (null when the artist record has no photo). */
const flat = ({ artist, ...r }: Row): Row => ({ ...r, artist_photo_url: artist?.photo_url ?? null });

/**
 * A face for workshops whose artist record has none: the artist photo database (artist_photos, 0043, filled from
 * Admin → Artists), then the photo files shipped with the site (lib/artist-photos.ts) until that migration is run.
 */
async function withArtistPhotos(rows: Row[], supabase: Awaited<ReturnType<typeof getSupabase>>): Promise<Row[]> {
  const need = [...new Set(rows.filter((r) => !r.artist_photo_url).map((r) => nameKey(r.choreographer_name)))];
  const db = new Map<string, string>();
  if (supabase && need.length > 0) {
    const { data } = await supabase.from("artist_photos").select("name_key, photo_url").in("name_key", need);
    for (const p of data ?? []) db.set(p.name_key as string, p.photo_url as string);
  }
  return rows.map((r) => (r.artist_photo_url ? r : { ...r, artist_photo_url: db.get(nameKey(r.choreographer_name)) ?? libraryPhoto(r.choreographer_name) }));
}

/** Adds interest counts and the trending flag from the workshop_stats view, and the booking state. */
async function withStats(rows: Row[]): Promise<Workshop[]> {
  return withBookingState(await statsOnly(rows));
}

async function statsOnly(raw: Row[]): Promise<Workshop[]> {
  const supabase = await getSupabase();
  const rows = await withArtistPhotos(raw.map(flat), supabase);
  if (!supabase || rows.length === 0) return rows.map((r) => ({ ...r, ...videoFields(r.video_url), interested: 0, trending: false }));
  const { data } = await supabase
    .from("workshop_stats")
    .select("workshop_id, interested, trending")
    .in("workshop_id", rows.map((r) => r.id));
  const stats = new Map((data ?? []).map((s) => [s.workshop_id as string, s as { interested: number; trending: boolean }]));
  return rows.map((r) => ({ ...r, ...videoFields(r.video_url), interested: stats.get(r.id)?.interested ?? 0, trending: stats.get(r.id)?.trending ?? false }));
}

/**
 * Approved workshops dancers still see, soonest first: each stays listed until the midnight (Bengaluru) after it
 * ends, showing "Class is over" from its end (lib/booking-status.ts). SQL fetches a safe window; the exact rule runs here.
 */
export async function getUpcomingWorkshops(): Promise<Workshop[]> {
  const supabase = await getSupabase();
  const now = Date.now();
  const since = new Date(now - LISTING_LOOKBACK_HOURS * 3600_000).toISOString();
  if (!supabase) return listedForDancers(withBookingState(sampleWorkshops(now), now), now);
  const { data, error } = await selectWorkshops((f) => supabase
    .from("workshops")
    .select(f)
    .eq("status", "approved")
    .gte("starts_at", since)
    .order("starts_at"));
  if (error) throw error;
  return listedForDancers(await withBookingOpen(await withStats(data as unknown as Row[])), now);
}

/** Every workshop of one studio (any status) from `sinceDays` ago onwards, for the studio dashboard. */
export async function getStudioWorkshops(studioId: string, sinceDays = 7): Promise<Workshop[]> {
  const supabase = await getSupabase();
  if (!supabase) return [];
  const { data, error } = await selectWorkshops((f) => supabase
    .from("workshops")
    .select(f)
    .eq("studio_id", studioId)
    .gte("starts_at", new Date(Date.now() - sinceDays * 86_400_000).toISOString())
    .order("starts_at"));
  if (error) throw error;
  return withStats(data as unknown as Row[]);
}

/** One studio's workshops that started before now, newest first (the dashboard's "Over" tab trims them to ended ones). */
export async function getStudioPastWorkshops(studioId: string, limit = 100): Promise<Workshop[]> {
  const supabase = await getSupabase();
  if (!supabase) return [];
  const { data, error } = await selectWorkshops((f) => supabase
    .from("workshops")
    .select(f)
    .eq("studio_id", studioId)
    .lt("starts_at", new Date().toISOString())
    .order("starts_at", { ascending: false })
    .limit(limit));
  if (error) throw error;
  return withStats(data as unknown as Row[]);
}

export async function getStudios(): Promise<Studio[]> {
  const supabase = await getSupabase();
  if (!supabase) return SAMPLE_STUDIOS;
  const { data, error } = await supabase
    .from("studios")
    .select(STUDIO_FIELDS)
    .order("name");
  if (error) throw error;
  return (data as unknown as Studio[]).map((s) => ({ ...s, google_rating: s.google_rating == null ? null : Number(s.google_rating) }));
}

/** Public studio columns (see the column grant in migration 0013). */
export const STUDIO_FIELDS =
  "id, slug, name, area, instagram, website, description, address, lat, lng, refund_policy_preset, refund_policy, " +
  "about, phone, whatsapp, hours, google_maps_url, google_rating, google_review_count, rating_updated_at, facilities, cover_image_url";

/** Teachers for one studio, or for every studio when no id is given, in display order. */
export async function getTeachers(studioId?: string): Promise<Teacher[]> {
  const supabase = await getSupabase();
  if (!supabase) return SAMPLE_TEACHERS.filter((t) => !studioId || t.studio_id === studioId);
  let q = supabase.from("studio_teachers").select("id, studio_id, name, instagram, photo_url, sort");
  if (studioId) q = q.eq("studio_id", studioId);
  const { data, error } = await q.order("sort").order("created_at");
  if (error) throw error;
  return data as Teacher[];
}

/**
 * Gallery photos for one studio, or every studio when no id is given, in display order. Never throws: before
 * migration 0022 is run (no table yet) or on any error, pages just show no gallery.
 */
export async function getStudioPhotos(studioId?: string): Promise<StudioPhoto[]> {
  const supabase = await getSupabase();
  if (!supabase) return SAMPLE_PHOTOS.filter((p) => !studioId || p.studio_id === studioId);
  let q = supabase.from("studio_photos").select("id, studio_id, url, sort");
  if (studioId) q = q.eq("studio_id", studioId);
  const { data, error } = await q.order("sort").order("created_at");
  if (error) { console.warn("[gallery] couldn't load studio photos:", error.message); return []; }
  return data as StudioPhoto[];
}

export async function getStudio(slug: string): Promise<Studio | null> {
  return (await getStudios()).find((s) => s.slug === slug) ?? null;
}

/** All workshops from the last week onwards, any status, for the admin page. */
export async function getAllWorkshopsForAdmin(): Promise<Workshop[]> {
  const supabase = await getSupabase();
  if (!supabase) return [];
  const { data, error } = await selectWorkshops((f) => supabase
    .from("workshops")
    .select(f)
    .gte("starts_at", new Date(Date.now() - 7 * 86_400_000).toISOString())
    .order("starts_at"));
  if (error) throw error;
  return withStats(data as unknown as Row[]);
}

/** Recent bookings for one studio (newest first), readable by that studio's members. */
export async function getStudioBookings(studioId: string): Promise<Booking[]> {
  const supabase = await getSupabase();
  if (!supabase) return [];
  const { data, error } = await supabase
    .from("bookings")
    .select("id, name, phone, email, age, amount_inr, list_price_inr, coupon_discount_inr, status, created_at, coupon:coupons(code), workshop:workshops!inner(title, choreographer_name, starts_at)")
    .eq("studio_id", studioId)
    .in("status", ["paid", "test"])
    .order("created_at", { ascending: false })
    .limit(200);
  if (error) throw error;
  return data as unknown as Booking[];
}

/** One approved workshop by id (sample data when no database). */
export async function getWorkshop(id: string): Promise<Workshop | null> {
  const supabase = await getSupabase();
  if (!supabase) return withBookingState(sampleWorkshops().filter((w) => w.id === id))[0] ?? null;
  const { data } = await selectWorkshops((f) => supabase.from("workshops").select(f).eq("id", id).eq("status", "approved").maybeSingle());
  if (!data) return null;
  return (await withStats([data as unknown as Row]))[0];
}

/** One approved workshop as its card needs it (with whether it can be booked now), for its shared page (/w/{id}). */
export async function getWorkshopCard(id: string): Promise<Workshop | null> {
  const w = await getWorkshop(id);
  return w ? (await withBookingOpen([w]))[0] : null;
}

/** The public page slug of a studio login's own studio (for its "My page" link). */
export async function getStudioSlug(studioId: string): Promise<string | null> {
  const supabase = await getSupabase();
  if (!supabase) return null;
  const { data } = await supabase.from("studios").select("slug").eq("id", studioId).maybeSingle();
  return (data?.slug as string | undefined) ?? null;
}

/** Whether a studio is unclaimed (listings copied from its own site, migration 0030). False before that migration. */
export async function isStudioUnclaimed(studioId: string): Promise<boolean> {
  const supabase = await getSupabase();
  if (!supabase) return false;
  const { data, error } = await supabase.from("studios").select("unclaimed").eq("id", studioId).maybeSingle();
  return !error && Boolean((data as { unclaimed?: boolean } | null)?.unclaimed);
}

/**
 * Every approved workshop one artist teaches (main artist or collab), from a year ago on, soonest first, for their
 * page (/artists/<slug>). Found by name (lib/artist-pages.ts): SQL narrows with ilike, the exact slug match runs here.
 */
export async function getArtistWorkshops(slug: string): Promise<Workshop[]> {
  const now = Date.now();
  const supabase = await getSupabase();
  if (!supabase) return withBookingState(sampleWorkshops(now), now).filter((w) => teaches(w, slug));
  const p = slugPattern(slug);
  const { data, error } = await selectWorkshops((f) => supabase
    .from("workshops")
    .select(f)
    .eq("status", "approved")
    .gte("starts_at", new Date(now - 365 * 86_400_000).toISOString())
    .or(`choreographer_name.ilike.${p},collab_name.ilike.${p}`)
    .order("starts_at")
    .limit(200));
  if (error) throw error;
  const mine = (data as unknown as Row[]).filter((w) => teaches(w, slug));
  return withBookingOpen(await withStats(mine));
}

/**
 * Every artist for /artists and the home row: those teaching upcoming workshops first (soonest first), then everyone
 * who taught on cueD in the last year, is in the artist directory or has a photo in the library, A to Z.
 * `upcoming` is getUpcomingWorkshops(), passed in when the page already has it.
 */
export async function getAllArtists(upcoming?: Workshop[]): Promise<ArtistChip[]> {
  const now = Date.now();
  const soon = artistRow(upcoming ?? (await getUpcomingWorkshops()), now - 3 * 3600_000, 1000);
  const others: KnownArtist[] = [];
  const supabase = await getSupabase();
  if (supabase) {
    const [past, directory, photos] = await Promise.all([
      supabase.from("workshops").select("choreographer_name, collab_name, studio:studios!inner(name)").eq("status", "approved").eq("is_sample", false)
        .gte("starts_at", new Date(now - 365 * 86_400_000).toISOString()).order("starts_at", { ascending: false }).limit(3000),
      supabase.from("choreographers").select("name, photo_url").in("status", ["listed", "approved"]).limit(2000),
      supabase.from("artist_photos").select("name, photo_url").limit(2000),
    ]);
    for (const w of (past.data ?? []) as unknown as { choreographer_name: string; collab_name?: string | null; studio: { name: string } }[]) {
      for (const n of w.collab_name ? [w.choreographer_name, w.collab_name] : [w.choreographer_name]) others.push({ name: n, photo: libraryPhoto(n), studio: w.studio.name });
    }
    for (const c of (directory.data ?? []) as { name: string; photo_url: string | null }[]) others.push({ name: c.name, photo: c.photo_url ?? libraryPhoto(c.name) });
    // The photo table holds several spellings per face; past workshops and the directory come first, so one wins.
    const photoBy = new Map(((photos.data ?? []) as { name: string; photo_url: string }[]).map((p) => [artistSlug(p.name), p.photo_url]));
    for (const o of others) o.photo ??= photoBy.get(artistSlug(o.name)) ?? null;
    for (const p of (photos.data ?? []) as { name: string; photo_url: string }[]) if (!others.some((o) => artistSlug(o.name) === artistSlug(p.name))) others.push({ name: p.name, photo: p.photo_url });
  }
  // The photo library shipped with the site (one name per face), so artists we have faces for are always listed.
  for (const names of Object.values(ARTIST_PHOTO_NAMES)) others.push({ name: names[0], photo: libraryPhoto(names[0]) });
  return allArtistChips(soon, others);
}

/** One artist from the full list by slug (for pages of artists with no workshops in the last year), or null. */
export async function findArtist(slug: string): Promise<ArtistChip | null> {
  return (await getAllArtists([])).find((a) => a.slug === slug) ?? null;
}
