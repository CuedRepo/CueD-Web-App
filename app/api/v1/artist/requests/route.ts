import { NextResponse, after } from "next/server";
import { fail, ok, preflight, readJson, requireArtist } from "@/lib/api";
import { listArtistRequests, sendRequest } from "@/lib/requests-server";
import { notifyStudioOfRequest } from "@/lib/notify";

export const OPTIONS = preflight;
export const dynamic = "force-dynamic";

/** GET /api/v1/artist/requests — this artist's requests, newest start first; a pending one in the past is "expired". */
export async function GET(req: Request) {
  const c = await requireArtist(req);
  if (c instanceof NextResponse) return c;
  return ok({ data: await listArtistRequests(c.db, c.artistId) });
}

/**
 * POST /api/v1/artist/requests — { hall_id, starts_at (ISO) or date + time (IST), duration_minutes (60–360, 30-minute
 * steps), song?, suggested_price_inr?, max_slots?, note? }. Must sit fully inside the hall's open hours, in the future,
 * not overlapping anything busy; up to 5 pending per artist and 2 per studio. 400 invalid_request with the reason.
 */
export async function POST(req: Request) {
  const c = await requireArtist(req);
  if (c instanceof NextResponse) return c;
  const r = await sendRequest(c.db, await readJson<Record<string, unknown>>(req));
  if ("error" in r) return fail(/up to \d requests/.test(r.error) ? 409 : 400, /up to \d requests/.test(r.error) ? "request_limit" : "invalid_request", r.error);
  after(() => notifyStudioOfRequest(r.id));
  return ok({ data: { id: r.id, status: "pending" } }, 201);
}
