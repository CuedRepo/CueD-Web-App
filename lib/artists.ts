import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import { getAdminSupabase } from "./admin";
import { slugify } from "./admin-studios";
import { parseInstagramHandle } from "./instagram";
import { supabaseConfigured } from "./supabase";
import { SAMPLE_ARTISTS } from "./sample-data";
import {
  MemoryArtistStore, createOrFindArtist, findOrCreateLegacyArtist, isArtistCode, longestNamePart, sameName, searchArtists,
  type Artist, type ArtistStore, type CreateResult, type NewArtistInput,
} from "./artist-core";

export { artistDisplay, likelyDuplicates } from "./artist-core";
export type { Artist } from "./artist-core";

export const ARTIST_FIELDS = "id, code, slug, name, instagram, photo_url, status";
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** Escapes LIKE wildcards so a handle such as dance_with_me matches only itself. */
const likeExact = (s: string) => s.replace(/[\\%_]/g, (c) => `\\${c}`);
/** Keeps only characters that are safe inside a PostgREST or() filter. */
const filterSafe = (s: string) => s.replace(/[^\p{L}\p{N} ._@-]/gu, "").trim().slice(0, 60);

/** The directory over Supabase. Writes happen only after the caller's role was checked (studio, admin). */
export class SupabaseArtistStore implements ArtistStore {
  constructor(private db: SupabaseClient) {}
  async byInstagram(handle: string) {
    const { data } = await this.db.from("choreographers").select(ARTIST_FIELDS).ilike("instagram", likeExact(handle)).limit(1).maybeSingle();
    return (data as Artist | null) ?? null;
  }
  async byPhoneKey(key: string) {
    const { data } = await this.db.from("artist_contacts").select("choreographer_id").eq("phone_key", key).limit(1).maybeSingle();
    return data ? getArtist(String(data.choreographer_id), this.db) : null;
  }
  async nameCandidates(name: string) {
    const part = filterSafe(longestNamePart(name)).replace(/[ ._@-]/g, "");
    if (!part) return [];
    const { data } = await this.db.from("choreographers").select(ARTIST_FIELDS).neq("status", "suspended")
      .ilike("name", `%${likeExact(part)}%`).order("created_at").limit(100);
    return (data ?? []) as Artist[];
  }
  async insertListed(input: NewArtistInput, studioId: string | null) {
    const { data, error } = await this.db.from("choreographers")
      .insert({ name: input.name, instagram: input.instagram, status: "listed", created_by_studio: studioId, slug: slugify(input.name) || "artist" })
      .select(ARTIST_FIELDS).single();
    if (error || !data) {
      // Someone added the same handle a moment ago: use theirs.
      const taken = error?.code === "23505" && input.instagram ? await this.byInstagram(input.instagram) : null;
      if (taken) return taken;
      throw new Error(error?.message ?? "Couldn't add the artist.");
    }
    const artist = data as Artist;
    if (input.phone || input.email) {
      await this.db.from("artist_contacts").upsert({ choreographer_id: artist.id, phone: input.phone, email: input.email }, { onConflict: "choreographer_id" });
    }
    return artist;
  }
  async setInstagram(id: string, handle: string) {
    await this.db.from("choreographers").update({ instagram: handle }).eq("id", id).eq("status", "listed").is("instagram", null);
  }
}

// Sample mode (no database): one in-memory directory per server process, seeded from lib/sample-data.ts.
let sampleStore: MemoryArtistStore | null = null;
export const getSampleStore = () => (sampleStore ??= new MemoryArtistStore(SAMPLE_ARTISTS.map((a) => ({ ...a }))));

/** The store to use: the service role when it's set (the caller's role is always checked first), else the caller's client. */
export function artistStore(callerDb?: SupabaseClient | null): ArtistStore {
  if (!supabaseConfigured) return getSampleStore();
  const db = getAdminSupabase() ?? callerDb;
  if (!db) return getSampleStore();
  return new SupabaseArtistStore(db);
}

/** Search by name, @handle or cueD ID. Approved and listed only (approved first); at most 20. */
export async function findArtists(query: string, callerDb?: SupabaseClient | null): Promise<Artist[]> {
  if (!supabaseConfigured) return searchArtists(getSampleStore().artists, query);
  const db = getAdminSupabase() ?? callerDb;
  if (!db) return [];
  const q = filterSafe(query);
  let req = db.from("choreographers").select(ARTIST_FIELDS).in("status", ["listed", "approved"]);
  if (q) {
    const handle = q.replace(/^@/, "");
    // Values are double-quoted so dots and spaces in names and handles are read as text.
    const ors = [`name.ilike."*${q}*"`, `instagram.ilike."*${handle}*"`];
    const part = longestNamePart(q).replace(/[@]/g, "");
    if (part && part !== q) ors.push(`name.ilike."*${part}*"`);
    if (isArtistCode(q)) ors.push(`code.eq.${q.toUpperCase()}`);
    req = req.or(ors.join(","));
  }
  const { data } = await req.order("name").limit(80);
  return searchArtists((data ?? []) as Artist[], query);
}

/** One artist by id, any status (null if missing). */
export async function getArtist(id: string, callerDb?: SupabaseClient | null): Promise<Artist | null> {
  if (!UUID.test(id) && supabaseConfigured) return null;
  if (!supabaseConfigured) return getSampleStore().artists.find((a) => a.id === id) ?? null;
  const db = getAdminSupabase() ?? callerDb;
  if (!db) return null;
  const { data } = await db.from("choreographers").select(ARTIST_FIELDS).eq("id", id).maybeSingle();
  return (data as Artist | null) ?? null;
}

/** One artist by cueD ID (not suspended), or null. */
export async function getArtistByCode(code: string, callerDb?: SupabaseClient | null): Promise<Artist | null> {
  if (!isArtistCode(code)) return null;
  const c = code.trim().toUpperCase();
  if (!supabaseConfigured) return getSampleStore().artists.find((a) => a.code === c && a.status !== "suspended") ?? null;
  const db = getAdminSupabase() ?? callerDb;
  if (!db) return null;
  const { data } = await db.from("choreographers").select(ARTIST_FIELDS).eq("code", c).neq("status", "suspended").maybeSingle();
  return (data as Artist | null) ?? null;
}

/** "+ Add a new artist" with the duplicate guard. `studioId` is who adds them (null for the admin). */
export async function createListedArtist(studioId: string | null, input: NewArtistInput, opts: { force?: boolean; callerDb?: SupabaseClient | null } = {}): Promise<CreateResult> {
  return createOrFindArtist(artistStore(opts.callerDb), input, studioId, opts.force);
}

/** Public fields of an artist for API responses. */
export const artistJson = (a: Artist) => ({ id: a.id, code: a.code, name: a.name, instagram: a.instagram, photo_url: a.photo_url, status: a.status });

export type ResolveContext = {
  studioId: string | null;
  /** On an edit or PATCH: the workshop's current artist and name, so resending the same name never switches artist. */
  current?: { choreographer_id: string | null; choreographer_name: string; artist_instagram: string | null } | null;
  /** Updates may leave the artist out (no change). */
  partial?: boolean;
  /** The message when a new workshop names no artist (the form says "Pick the artist."). */
  missingMessage?: string;
  callerDb?: SupabaseClient | null;
};

/**
 * Which artist a workshop save is for. Prefers `choreographer_id` (the picker, newer apps). Older clients that send
 * only `choreographer_name` (+ `artist_instagram`) are linked with findOrCreateLegacyArtist, so they never make a
 * duplicate. Returns null when an update doesn't touch the artist.
 */
export async function resolveWorkshopArtist(raw: Record<string, unknown>, ctx: ResolveContext): Promise<{ artist: Artist } | { error: string } | null> {
  const id = String(raw.choreographer_id ?? "").trim();
  if (id) {
    const artist = await getArtist(id, ctx.callerDb);
    if (!artist) return { error: "That artist isn't on cueD. Pick them again." };
    if (artist.status === "suspended" && artist.id !== ctx.current?.choreographer_id) return { error: "That artist isn't available on cueD right now. Pick someone else." };
    return { artist };
  }
  const hasName = typeof raw.choreographer_name === "string" && raw.choreographer_name.trim() !== "";
  const hasHandle = raw.artist_instagram !== undefined;
  if (!hasName && !(ctx.partial && hasHandle && ctx.current)) {
    return ctx.partial ? null : { error: ctx.missingMessage ?? "Pick the artist." };
  }
  const name = hasName ? String(raw.choreographer_name).trim() : ctx.current!.choreographer_name;
  const handle = hasHandle ? parseInstagramHandle(raw.artist_instagram) : hasName ? null : ctx.current?.artist_instagram ?? null;
  if (handle === false) return { error: "That doesn't look like an Instagram handle. Type it like @artist." };
  // Same name (and no different handle) as the artist already linked: keep them.
  const cur = ctx.current;
  if (cur?.choreographer_id && sameName(cur.choreographer_name, name)) {
    const linked = await getArtist(cur.choreographer_id, ctx.callerDb);
    if (linked && (!handle || linked.instagram?.toLowerCase() === handle.toLowerCase())) return { artist: linked };
  }
  const r = await findOrCreateLegacyArtist(artistStore(ctx.callerDb), name, handle, ctx.studioId);
  return "error" in r ? r : { artist: r };
}

export type AdminArtist = Artist & {
  user_id: string | null; created_by_studio: string | null; created_at: string;
  phone: string | null; whatsapp: string | null; email: string | null; workshops: number;
};

/** Every artist with private fields and workshop counts, for /admin. Callers must check the admin role first. */
export async function getArtistsForAdmin(): Promise<AdminArtist[]> {
  if (!supabaseConfigured) {
    return getSampleStore().artists.map((a) => ({ ...a, user_id: null, created_by_studio: a.created_by_studio ?? null, created_at: "2026-12-01T00:00:00Z", phone: a.phone ?? null, whatsapp: null, email: a.email ?? null, workshops: 0 }));
  }
  const db = getAdminSupabase();
  if (!db) return [];
  const [{ data: rows, error }, { data: contacts }, { data: links }] = await Promise.all([
    db.from("choreographers").select(`${ARTIST_FIELDS}, user_id, created_by_studio, created_at`).order("name").limit(5000),
    db.from("artist_contacts").select("choreographer_id, phone, whatsapp, email").limit(5000),
    db.from("workshops").select("choreographer_id").not("choreographer_id", "is", null).limit(20000),
  ]);
  if (error) return []; // before migration 0023
  const c = new Map((contacts ?? []).map((r) => [r.choreographer_id as string, r as { phone: string | null; whatsapp: string | null; email: string | null }]));
  const n = new Map<string, number>();
  for (const l of links ?? []) n.set(l.choreographer_id as string, (n.get(l.choreographer_id as string) ?? 0) + 1);
  return ((rows ?? []) as unknown as (Artist & { user_id: string | null; created_by_studio: string | null; created_at: string })[]).map((a) => ({
    ...a, phone: c.get(a.id)?.phone ?? null, whatsapp: c.get(a.id)?.whatsapp ?? null, email: c.get(a.id)?.email ?? null, workshops: n.get(a.id) ?? 0,
  }));
}
