import { clientFor, fail, ok, preflight, readJson } from "@/lib/api";
import { getAdminSupabase } from "@/lib/admin";
import { MEDIA_BUCKET, MEDIA_MAX_BYTES, MEDIA_TYPES, type MediaKind } from "@/lib/media";

export const OPTIONS = preflight;
export const dynamic = "force-dynamic";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/**
 * POST /api/v1/studio/uploads — { kind: "poster" | "video" | "photo", content_type, size } returns a one-time signed URL
 * for uploading one file straight to Supabase Storage (files never pass through this server, which caps request
 * bodies at a few MB). Studios upload into their own folder; the site admin may pass `studio_id`.
 * After the upload, save `public_url` as the workshop's poster_url or video_url, or add it with POST /studio/photos.
 * Artists (and applicants) send scope: "artist" with kind "photo" for their profile photo.
 */
export async function POST(req: Request) {
  const db = await clientFor(req);
  const admin = getAdminSupabase();
  if (!db || !admin) return fail(503, "not_configured", "Uploads need the database connected.");
  const { data: { user } } = await db.auth.getUser();
  if (!user) return fail(401, "unauthorized", "Sign in as a studio first.");
  const { data: profile } = await db.from("profiles").select("role, studio_id").eq("id", user.id).maybeSingle();
  const b = await readJson<{ kind: string; content_type: string; size: number; studio_id: string; scope: string }>(req);

  // The folder comes from the caller's own profile; only the admin may name a studio.
  // scope "artist": a person's own artist photo (applying or approved), in artists/{their user id}/. Photos only.
  let folder: string | null = null;
  let studioId: string | null = null;
  if (b.scope === "artist") {
    if (profile?.role === "studio") return fail(403, "studio_account", "Studio logins can't have an artist profile.");
    if (b.kind !== "photo") return fail(400, "invalid_kind", 'Artist uploads must be kind "photo".');
    folder = `artists/${user.id}`;
  } else if (profile?.role === "studio" && profile.studio_id) studioId = profile.studio_id as string;
  else if (profile?.role === "admin") {
    studioId = typeof b.studio_id === "string" && UUID.test(b.studio_id) ? b.studio_id : null;
    if (!studioId) return fail(400, "studio_required", "Pick the studio first, then upload.");
  } else return fail(403, "not_a_studio", "Only studios can upload workshop media.");

  const kind = b.kind === "poster" || b.kind === "video" || b.kind === "photo" ? (b.kind as MediaKind) : null;
  if (!kind) return fail(400, "invalid_kind", 'kind must be "poster", "video" or "photo".');
  const ext = MEDIA_TYPES[kind][String(b.content_type ?? "").toLowerCase()];
  if (!ext) return fail(400, "invalid_type", kind === "video" ? "Videos must be MP4, WebM or MOV." : `${kind === "photo" ? "Photos" : "Posters"} must be JPG, PNG or WebP.`);
  const size = Number(b.size);
  if (!Number.isFinite(size) || size <= 0) return fail(400, "invalid_size", "size (bytes) is required.");
  if (size > MEDIA_MAX_BYTES[kind]) return fail(413, "too_large", kind === "video" ? "Videos can be up to 50 MB. Trim the clip or lower its quality." : `${kind === "photo" ? "Photos" : "Posters"} can be up to 5 MB.`);

  const path = `${folder ?? studioId}/${crypto.randomUUID()}.${ext}`;
  const bucket = admin.storage.from(MEDIA_BUCKET);
  const { data, error } = await bucket.createSignedUploadUrl(path);
  if (error || !data) return fail(500, "upload_url_failed", "Couldn't start the upload. Try again.");
  return ok({ upload_url: data.signedUrl, token: data.token, path: data.path, public_url: bucket.getPublicUrl(path).data.publicUrl, max_bytes: MEDIA_MAX_BYTES[kind] }, 201);
}
