import { NextResponse } from "next/server";
import { ok, preflight, requireStudio } from "@/lib/api";
import { listStudioRequests } from "@/lib/requests-server";

export const OPTIONS = preflight;
export const dynamic = "force-dynamic";

/**
 * GET /api/v1/studio/requests — artists' workshop requests to this studio: { pending: [...], answered: [...] }
 * (answered = the last 30 days). Each has the artist (id, code, name, instagram, photo_url), their phone and WhatsApp,
 * the hall, starts_at, duration_minutes, song, suggested_price_inr, max_slots, note and status.
 * Accept by creating the workshop with POST /studio/workshops and `request_id`.
 */
export async function GET(req: Request) {
  const c = await requireStudio(req);
  if (c instanceof NextResponse) return c;
  return ok({ data: await listStudioRequests(c.db, c.studioId) });
}
