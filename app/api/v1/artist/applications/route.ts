import { after } from "next/server";
import { clientFor, fail, ok, preflight, readJson } from "@/lib/api";
import { submitApplication } from "@/lib/artist-accounts";
import { notifyAdminsOfApplication } from "@/lib/notify";

export const OPTIONS = preflight;

/**
 * POST /api/v1/artist/applications — apply for an artist account (any signed-in person, not a studio login):
 * { name, instagram, phone, whatsapp | whatsapp_same, bio?, showreel_url?, experience?, photo_url?, claim_code? }.
 * `claim_code` is the cueD ID of a listed artist they say they are. The admin approves it.
 * 409 already_pending when one is waiting; 400 invalid_application otherwise.
 */
export async function POST(req: Request) {
  const db = await clientFor(req);
  if (!db) return fail(503, "not_configured", "The database isn't connected yet.");
  const { data: { user } } = await db.auth.getUser();
  if (!user) return fail(401, "unauthorized", "Sign in first.");
  const { data: profile } = await db.from("profiles").select("role").eq("id", user.id).maybeSingle();
  const body = await readJson<Record<string, unknown>>(req);
  const r = await submitApplication(db, user.id, profile?.role as string | undefined, body, typeof body.claim_code === "string" ? body.claim_code : null);
  if ("error" in r) return fail(/waiting/.test(r.error) ? 409 : profile?.role === "studio" ? 403 : 400, /waiting/.test(r.error) ? "already_pending" : "invalid_application", r.error);
  after(() => notifyAdminsOfApplication(r.id));
  return ok({ data: { id: r.id, status: "pending" } }, 201);
}
