import { NextResponse } from "next/server";
import { ok, preflight, requireDirectoryReader } from "@/lib/api";
import { artistJson, findArtists } from "@/lib/artists";

export const OPTIONS = preflight;

/**
 * GET /api/v1/artists?q= — search the shared artist directory by name, @handle or cueD ID (studio or admin login).
 * Approved and listed artists only, approved first, at most 20: { data: [{ id, code, name, instagram, photo_url, status }] }.
 */
export async function GET(req: Request) {
  const c = await requireDirectoryReader(req);
  if (c instanceof NextResponse) return c;
  const q = new URL(req.url).searchParams.get("q") ?? "";
  const list = await findArtists(q.slice(0, 80), c.db);
  return ok({ data: list.map(artistJson) });
}
