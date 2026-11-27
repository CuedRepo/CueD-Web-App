import { getSupabase } from "@/lib/supabase";
import { fail, ok, preflight, readJson } from "@/lib/api";

export const OPTIONS = preflight;

/** POST /api/v1/workshops/{id}/interest  { client_id } — toggles "Interested" for one device. */
export async function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { client_id } = await readJson<{ client_id: string }>(req);
  if (!client_id || client_id.length < 8 || client_id.length > 64) return fail(400, "invalid_client", "client_id must be 8–64 characters (a random id kept on the device).");
  const db = await getSupabase();
  if (!db) return fail(503, "not_configured", "The database isn't connected yet.");
  const { data, error } = await db.rpc("toggle_interest", { p_workshop: (await params).id, p_client: client_id });
  if (error) return fail(404, "not_found", "Workshop not found.");
  return ok({ interested: data as boolean });
}
