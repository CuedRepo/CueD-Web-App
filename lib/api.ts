import "server-only";
import { NextResponse } from "next/server";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { getSupabase } from "./supabase";

/** Mobile apps and other sites call the API directly, so every v1 response allows cross-origin use. */
const CORS = {
  "access-control-allow-origin": "*",
  "access-control-allow-methods": "GET, POST, PUT, PATCH, DELETE, OPTIONS",
  "access-control-allow-headers": "authorization, content-type",
  "access-control-max-age": "86400",
};

export const ok = (data: unknown, status = 200) => NextResponse.json(data, { status, headers: CORS });
/** `extra` adds fields next to `error`, e.g. the possible matches on a 409. */
export const fail = (status: number, code: string, message: string, extra: Record<string, unknown> = {}) =>
  NextResponse.json({ ...extra, error: { code, message } }, { status, headers: CORS });
export const preflight = () => new NextResponse(null, { status: 204, headers: CORS });

export async function readJson<T>(req: Request): Promise<Partial<T>> {
  return (await req.json().catch(() => ({}))) as Partial<T>;
}

/**
 * The caller's Supabase client. Apps send `Authorization: Bearer <access_token>` (from /api/v1/auth/verify);
 * the website uses its sign-in cookie. Row-level security then applies as that user.
 */
export async function clientFor(req: Request): Promise<SupabaseClient | null> {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL, anon = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  if (!url || !anon) return null;
  const token = req.headers.get("authorization")?.match(/^Bearer\s+(.+)$/i)?.[1];
  if (token) {
    return createClient(url, anon, { auth: { persistSession: false }, global: { headers: { Authorization: `Bearer ${token}` } } });
  }
  return (await getSupabase()) as unknown as SupabaseClient;
}

export type StudioCaller = { db: SupabaseClient; userId: string; studioId: string };

/** Resolves a signed-in studio account, or returns the error response to send. */
export async function requireStudio(req: Request): Promise<StudioCaller | NextResponse> {
  const db = await clientFor(req);
  if (!db) return fail(503, "not_configured", "The database isn't connected yet.");
  const { data: { user } } = await db.auth.getUser();
  if (!user) return fail(401, "unauthorized", "Sign in as a studio first.");
  const { data: profile } = await db.from("profiles").select("role, studio_id").eq("id", user.id).maybeSingle();
  if (profile?.role !== "studio" || !profile.studio_id) return fail(403, "not_a_studio", "This account isn't linked to a studio.");
  return { db, userId: user.id, studioId: profile.studio_id as string };
}

/** Who may search the artist directory: a studio login, the site admin, or an approved artist. */
export async function requireDirectoryReader(req: Request): Promise<{ db: SupabaseClient; userId: string; role: "studio" | "admin" | "artist"; studioId: string | null } | NextResponse> {
  const db = await clientFor(req);
  if (!db) return fail(503, "not_configured", "The database isn't connected yet.");
  const { data: { user } } = await db.auth.getUser();
  if (!user) return fail(401, "unauthorized", "Sign in first.");
  const { data: profile } = await db.from("profiles").select("role, studio_id").eq("id", user.id).maybeSingle();
  if (profile?.role === "studio" && profile.studio_id) return { db, userId: user.id, role: "studio", studioId: profile.studio_id as string };
  if (profile?.role === "admin") return { db, userId: user.id, role: "admin", studioId: null };
  const { data: artistId } = await db.rpc("my_artist_id");
  if (artistId) return { db, userId: user.id, role: "artist", studioId: null };
  return fail(403, "forbidden", "Only studios, approved artists and the cueD team can search artists.");
}

export type ArtistCaller = { db: SupabaseClient; userId: string; artistId: string };

/** An approved artist's login (pending, rejected or suspended applicants get 403 not_an_artist). */
export async function requireArtist(req: Request): Promise<ArtistCaller | NextResponse> {
  const db = await clientFor(req);
  if (!db) return fail(503, "not_configured", "The database isn't connected yet.");
  const { data: { user } } = await db.auth.getUser();
  if (!user) return fail(401, "unauthorized", "Sign in first.");
  const { data: artistId, error } = await db.rpc("my_artist_id");
  if (error || !artistId) return fail(403, "not_an_artist", "This account isn't an approved artist on cueD.");
  return { db, userId: user.id, artistId: String(artistId) };
}

/** The site admin's login, or the error response to send. */
export async function requireAdmin(req: Request): Promise<{ db: SupabaseClient; userId: string } | NextResponse> {
  const db = await clientFor(req);
  if (!db) return fail(503, "not_configured", "The database isn't connected yet.");
  const { data: { user } } = await db.auth.getUser();
  if (!user) return fail(401, "unauthorized", "Sign in first.");
  const { data: profile } = await db.from("profiles").select("role").eq("id", user.id).maybeSingle();
  if (profile?.role !== "admin") return fail(403, "forbidden", "Site admin only.");
  return { db, userId: user.id };
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/**
 * A studio login (its own studio, whatever the request says) or the site admin, who must name the studio
 * with `studioId` (from the body or ?studio_id=). Returns the error response to send otherwise.
 */
export async function requireStudioOrAdmin(req: Request, studioId?: unknown): Promise<(StudioCaller & { admin: boolean }) | NextResponse> {
  const db = await clientFor(req);
  if (!db) return fail(503, "not_configured", "The database isn't connected yet.");
  const { data: { user } } = await db.auth.getUser();
  if (!user) return fail(401, "unauthorized", "Sign in as a studio first.");
  const { data: profile } = await db.from("profiles").select("role, studio_id").eq("id", user.id).maybeSingle();
  if (profile?.role === "studio" && profile.studio_id) return { db, userId: user.id, studioId: profile.studio_id as string, admin: false };
  if (profile?.role === "admin") {
    if (typeof studioId !== "string" || !UUID.test(studioId)) return fail(400, "studio_required", "Send studio_id: which studio this is for.");
    return { db, userId: user.id, studioId, admin: true };
  }
  return fail(403, "not_a_studio", "This account isn't linked to a studio.");
}
