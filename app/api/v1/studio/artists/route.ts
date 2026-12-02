import { NextResponse } from "next/server";
import { ok, fail, preflight, readJson, requireDirectoryReader, requireStudio } from "@/lib/api";
import { browseArtists } from "@/lib/artist-dashboard-server";
import { artistJson, createListedArtist } from "@/lib/artists";
import { EXISTING_ARTIST_MESSAGE, parseNewArtist } from "@/lib/artist-core";

export const OPTIONS = preflight;
export const dynamic = "force-dynamic";

/**
 * GET /api/v1/studio/artists?q= — the studio's Artists tab: approved artists first, then listed ones (not on cueD
 * yet); suspended never. Each with code, name, instagram, photo_url, status, phone, whatsapp, `workshops` (live on
 * cueD) and `at_this_studio`. Without q: everyone (up to 300).
 */
export async function GET(req: Request) {
  const c = await requireStudio(req);
  if (c instanceof NextResponse) return c;
  const q = (new URL(req.url).searchParams.get("q") ?? "").slice(0, 80);
  const list = await browseArtists(c.db, c.studioId, q);
  return ok({ data: list.map((a) => ({
    id: a.id, code: a.code, name: a.name, instagram: a.instagram, photo_url: a.photo_url, status: a.status,
    phone: a.phone, whatsapp: a.whatsapp, workshops: a.workshops, at_this_studio: a.atThisStudio,
  })) });
}
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/**
 * POST /api/v1/studio/artists — add an artist to the shared directory: { name, instagram?, phone?, email?, force? }.
 * Needs a name and an Instagram handle or phone. Duplicate guard:
 * - handle or phone already on cueD → 200 { data, existing: true } (that artist, nothing created);
 * - a matching name → 409 similar_name with `matches` ("Is this them?"); send again with force: true to add anyway;
 * - otherwise → 201 { data, existing: false }.
 * Studio logins add for their own studio; the admin may pass studio_id.
 */
export async function POST(req: Request) {
  const c = await requireDirectoryReader(req);
  if (c instanceof NextResponse) return c;
  if (c.role === "artist") return fail(403, "not_a_studio", "Only studios and the cueD team add artists.");
  const body = await readJson<Record<string, unknown>>(req);
  const parsed = parseNewArtist(body);
  if ("error" in parsed) return fail(400, "invalid_artist", parsed.error);
  const studioId = c.role === "studio" ? c.studioId : typeof body.studio_id === "string" && UUID.test(body.studio_id) ? body.studio_id : null;
  try {
    const r = await createListedArtist(studioId, parsed.data, { force: body.force === true, callerDb: c.db });
    if (r.kind === "existing") return ok({ data: artistJson(r.artist), existing: true, matched_by: r.matchedBy, message: EXISTING_ARTIST_MESSAGE });
    if (r.kind === "unavailable") return fail(409, "artist_unavailable", "That artist isn't available on cueD right now. Contact the cueD team.");
    if (r.kind === "similar") {
      return fail(409, "similar_name", "Is this them? An artist with a matching name is already on cueD.", { matches: r.matches.map(artistJson) });
    }
    return ok({ data: artistJson(r.artist), existing: false }, 201);
  } catch (e) {
    return fail(500, "create_failed", (e as Error).message || "Couldn't add the artist.");
  }
}
