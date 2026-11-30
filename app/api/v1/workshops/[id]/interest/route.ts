import { createHash } from "node:crypto";
import { getAdminSupabase } from "@/lib/admin";
import { fail, ok, preflight, readJson } from "@/lib/api";

export const OPTIONS = preflight;

/**
 * One-way hash of the caller's network address, so hearts can be limited per network without storing IPs.
 * Vercel sets x-forwarded-for itself (the client can't choose the first entry).
 */
function networkHash(req: Request): string | null {
  const ip = (req.headers.get("x-forwarded-for")?.split(",")[0] ?? req.headers.get("x-real-ip") ?? "").trim();
  if (!ip) return null;
  const salt = process.env.INTEREST_SALT ?? process.env.SUPABASE_SERVICE_ROLE_KEY ?? "cued";
  return createHash("sha256").update(`${salt}:${ip}`).digest("hex").slice(0, 32);
}

/**
 * POST /api/v1/workshops/{id}/interest  { client_id } — toggles "Interested" for one device.
 * 429 too_many when one network has added 10 hearts to this workshop in the last hour.
 */
export async function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { client_id } = await readJson<{ client_id: string }>(req);
  if (!client_id || client_id.length < 8 || client_id.length > 64) return fail(400, "invalid_client", "client_id must be 8–64 characters (a random id kept on the device).");
  // The database function only runs with the server key (migration 0018), so the per-network limit can't be skipped.
  const db = getAdminSupabase();
  if (!db) return fail(503, "not_configured", "The database isn't connected yet.");
  const { data, error } = await db.rpc("toggle_interest", { p_workshop: (await params).id, p_client: client_id, p_ip: networkHash(req) });
  if (error) return fail(404, "not_found", "Workshop not found.");
  if (data === null) return fail(429, "too_many", "Too many hearts from this network. Try again in a bit.");
  return ok({ interested: data as boolean });
}
