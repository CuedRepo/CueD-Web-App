import { NextResponse } from "next/server";
import { clientFor, fail, ok, preflight, readJson, requireArtist } from "@/lib/api";
import { getLatestApplication, getMyArtist, saveMyArtistProfile } from "@/lib/artist-accounts";
import { artistJson } from "@/lib/artists";

export const OPTIONS = preflight;
export const dynamic = "force-dynamic";

/**
 * GET /api/v1/artist/me — any signed-in account: `status` is "approved", "suspended" or "none"; approved artists get
 * `artist` (id, code, name, instagram, photo_url) and `contacts`; everyone gets their latest `application` (or null).
 */
export async function GET(req: Request) {
  const db = await clientFor(req);
  if (!db) return fail(503, "not_configured", "The database isn't connected yet.");
  const { data: { user } } = await db.auth.getUser();
  if (!user) return fail(401, "unauthorized", "Sign in first.");
  const [mine, application] = await Promise.all([getMyArtist(user.id), getLatestApplication(user.id)]);
  const status = mine?.artist.status === "approved" ? "approved" : mine?.artist.status === "suspended" ? "suspended" : "none";
  return ok({
    data: {
      status,
      artist: status === "approved" ? artistJson(mine!.artist) : null,
      contacts: status === "approved" ? mine!.contacts : null,
      application: application && { id: application.id, status: application.status, admin_note: application.admin_note, created_at: application.created_at, name: application.name, instagram: application.instagram },
    },
  });
}

/**
 * PATCH /api/v1/artist/me — approved artists edit their profile: { name, instagram, phone, whatsapp | whatsapp_same,
 * bio, showreel_url, experience, photo_url } (send the whole profile). Live for studios at once.
 */
export async function PATCH(req: Request) {
  const c = await requireArtist(req);
  if (c instanceof NextResponse) return c;
  const body = await readJson<Record<string, unknown>>(req);
  const r = await saveMyArtistProfile(c.db, c.userId, c.artistId, body);
  if ("error" in r) return fail(400, "invalid_profile", r.error);
  const mine = await getMyArtist(c.userId);
  return ok({ data: { artist: mine ? artistJson(mine.artist) : null, contacts: mine?.contacts ?? null } });
}
