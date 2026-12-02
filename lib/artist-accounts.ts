import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import { getAdminSupabase } from "./admin";
import { ARTIST_FIELDS, SupabaseArtistStore } from "./artists";
import { phoneKey, sameName, type Artist } from "./artist-core";
import { applicationDbError, parseArtistDetails } from "./artist-application";

// Artist accounts (part C) on the server: an approved artist is a choreographers row with user_id = them and status
// 'approved'. Reads of user_id and contacts use the service role, always after the caller's identity is known.

export type ArtistContacts = { phone: string | null; whatsapp: string | null; email: string | null; bio: string | null; showreel_url: string | null; experience: string | null };
export type MyArtist = { artist: Artist; contacts: ArtistContacts | null };
export type Application = {
  id: string; user_id: string; claim_choreographer_id: string | null; name: string; instagram: string; phone: string; whatsapp: string | null;
  bio: string | null; showreel_url: string | null; experience: string | null; photo_url: string | null;
  status: "pending" | "approved" | "rejected"; admin_note: string | null; created_at: string; decided_at: string | null;
};
const APP_FIELDS = "id, user_id, claim_choreographer_id, name, instagram, phone, whatsapp, bio, showreel_url, experience, photo_url, status, admin_note, created_at, decided_at";
const CONTACT_FIELDS = "phone, whatsapp, email, bio, showreel_url, experience";

/** This login's artist record (any status) and contacts, or null. */
export async function getMyArtist(userId: string): Promise<MyArtist | null> {
  const db = getAdminSupabase();
  if (!db) return null;
  const { data, error } = await db.from("choreographers").select(ARTIST_FIELDS).eq("user_id", userId).maybeSingle();
  if (error || !data) return null;
  const artist = data as Artist;
  const { data: c } = await db.from("artist_contacts").select(CONTACT_FIELDS).eq("choreographer_id", artist.id).maybeSingle();
  return { artist, contacts: (c as ArtistContacts | null) ?? null };
}

/** The person's newest application, or null. */
export async function getLatestApplication(userId: string): Promise<Application | null> {
  const db = getAdminSupabase();
  if (!db) return null;
  const { data } = await db.from("artist_applications").select(APP_FIELDS).eq("user_id", userId).order("created_at", { ascending: false }).limit(1).maybeSingle();
  return (data as Application | null) ?? null;
}

/** A listed artist (no login yet) by cueD ID or Instagram handle, for "Are you already on cueD?". */
export async function findClaimable(by: { code?: string; instagram?: string }): Promise<Artist | null> {
  const db = getAdminSupabase();
  if (!db) return null;
  let q = db.from("choreographers").select(ARTIST_FIELDS).eq("status", "listed").is("user_id", null);
  if (by.code) q = q.eq("code", by.code.trim().toUpperCase());
  else if (by.instagram) q = q.ilike("instagram", by.instagram.replace(/[\\%_]/g, (c) => `\\${c}`));
  else return null;
  const { data } = await q.limit(1).maybeSingle();
  return (data as Artist | null) ?? null;
}

/**
 * Sends an application for this signed-in person (not a studio or admin login, not already an artist, nothing pending).
 * `claimCode` is the cueD ID of a listed artist they say they are; the admin still approves it.
 * Inserted with the person's own client, so row security applies too.
 */
export async function submitApplication(userDb: SupabaseClient, userId: string, role: string | null | undefined, raw: Record<string, unknown>, claimCode?: string | null): Promise<{ id: string } | { error: string }> {
  if (role === "studio") return { error: "Studio logins can't be artists. Sign in with your own account." };
  if (role === "admin") return { error: "Admin accounts can't apply." };
  const mine = await getMyArtist(userId);
  if (mine?.artist.status === "approved") return { error: "You're already an artist on cueD." };
  if (mine?.artist.status === "suspended") return { error: "Your artist account is paused. Contact the cueD team." };
  const latest = await getLatestApplication(userId);
  if (latest?.status === "pending") return { error: "You already have an application waiting." };
  const parsed = parseArtistDetails(raw, userId);
  if ("error" in parsed) return parsed;
  let claim: string | null = null;
  if (claimCode) {
    const a = await findClaimable({ code: claimCode });
    if (!a) return { error: "That cueD ID isn't a listed artist any more. Apply without it and we'll sort it out." };
    claim = a.id;
  }
  const { data, error } = await userDb.from("artist_applications").insert({ ...parsed.data, user_id: userId, claim_choreographer_id: claim }).select("id").single();
  if (error || !data) return { error: applicationDbError(error?.message) };
  return { id: data.id as string };
}

/** An approved artist saves their profile: name, photo, Instagram (re-checked) and contacts. Live for studios at once. */
export async function saveMyArtistProfile(userDb: SupabaseClient, userId: string, artistId: string, raw: Record<string, unknown>): Promise<{ ok: true } | { error: string }> {
  // An unchanged photo may not be their own upload (e.g. one carried over from their listed record): keep it as is.
  const current = (await getMyArtist(userId))?.artist;
  const keepPhoto = !!current?.photo_url && String(raw.photo_url ?? "").trim() === current.photo_url;
  const parsed = parseArtistDetails({ ...raw, photo_url: keepPhoto ? "" : raw.photo_url }, userId);
  if ("error" in parsed) return parsed;
  const d = parsed.data;
  const photo = keepPhoto ? current!.photo_url : d.photo_url;
  const { error } = await userDb.rpc("update_my_artist_profile", { p_name: d.name, p_photo_url: photo, p_instagram: d.instagram });
  if (error) return { error: applicationDbError(error.message) };
  const { error: cErr } = await userDb.from("artist_contacts").upsert({
    choreographer_id: artistId, phone: d.phone, whatsapp: d.whatsapp, bio: d.bio, showreel_url: d.showreel_url, experience: d.experience, updated_at: new Date().toISOString(),
  }, { onConflict: "choreographer_id" });
  return cErr ? { error: "Saved your name and Instagram, but not your contact details. Try again." } : { ok: true };
}

/** Approve (optionally linking an existing listed artist) through the database function. Admin callers only. */
export async function approveApplication(callerDb: SupabaseClient | null, appId: string, linkTo?: string | null): Promise<{ artistId: string } | { error: string }> {
  const db = callerDb ?? getAdminSupabase();
  if (!db) return { error: "The database isn't connected." };
  const { data, error } = await db.rpc("approve_artist_application", { app_id: appId, link_to: linkTo || null });
  return error ? { error: applicationDbError(error.message) } : { artistId: String(data) };
}

export async function rejectApplication(callerDb: SupabaseClient | null, appId: string, note: string): Promise<{ ok: true } | { error: string }> {
  const db = callerDb ?? getAdminSupabase();
  if (!db) return { error: "The database isn't connected." };
  if (!note.trim()) return { error: "Add a short note for the artist." };
  const { error } = await db.rpc("reject_artist_application", { app_id: appId, note: note.trim().slice(0, 500) });
  return error ? { error: applicationDbError(error.message) } : { ok: true };
}

export type AdminApplication = Application & {
  login_email: string | null;
  claim: (Artist & { email: string | null }) | null;
  /** Login email equals the claimed artist's stored email: a quick check for the admin. */
  email_matches: boolean;
  /** Possible existing records of this person: same handle, phone or name. */
  matches: (Artist & { why: string[] })[];
};

/** Pending applications with everything the admin needs to decide, oldest first. */
export async function getApplicationsForAdmin(): Promise<AdminApplication[]> {
  const db = getAdminSupabase();
  if (!db) return [];
  const { data, error } = await db.from("artist_applications").select(APP_FIELDS).eq("status", "pending").order("created_at").limit(100);
  if (error || !data?.length) return [];
  const apps = data as Application[];
  const store = new SupabaseArtistStore(db);
  const [{ data: profiles }, { data: claims }] = await Promise.all([
    db.from("profiles").select("id, email").in("id", apps.map((a) => a.user_id)),
    db.from("choreographers").select(ARTIST_FIELDS).in("id", apps.map((a) => a.claim_choreographer_id).filter(Boolean) as string[]),
  ]);
  const { data: claimContacts } = await db.from("artist_contacts").select("choreographer_id, email").in("choreographer_id", (claims ?? []).map((c) => c.id as string));
  const emailOf = new Map((profiles ?? []).map((p) => [p.id as string, (p.email as string | null) ?? null]));
  const claimEmail = new Map((claimContacts ?? []).map((c) => [c.choreographer_id as string, (c.email as string | null) ?? null]));
  return Promise.all(apps.map(async (a) => {
    const login = emailOf.get(a.user_id) ?? null;
    const claimRow = (claims ?? []).find((c) => c.id === a.claim_choreographer_id) as Artist | undefined;
    const claim = claimRow ? { ...claimRow, email: claimEmail.get(claimRow.id) ?? null } : null;
    const found = new Map<string, Artist & { why: string[] }>();
    const add = (x: Artist | null, why: string) => {
      if (!x || x.id === claim?.id) return;
      const m = found.get(x.id) ?? { ...x, why: [] };
      if (!m.why.includes(why)) m.why.push(why);
      found.set(x.id, m);
    };
    add(await store.byInstagram(a.instagram), "same Instagram");
    const key = phoneKey(a.phone);
    if (key) add(await store.byPhoneKey(key), "same phone");
    for (const c of await store.nameCandidates(a.name)) if (sameName(c.name, a.name)) add(c, "similar name");
    return {
      ...a, login_email: login, claim,
      email_matches: Boolean(login && claim?.email && login.toLowerCase() === claim.email.toLowerCase()),
      matches: [...found.values()],
    };
  }));
}
