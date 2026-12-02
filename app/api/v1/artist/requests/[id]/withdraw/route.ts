import { NextResponse } from "next/server";
import { fail, ok, preflight, requireArtist } from "@/lib/api";
import { withdrawRequest } from "@/lib/requests-server";

export const OPTIONS = preflight;

/** POST /api/v1/artist/requests/{id}/withdraw — withdraws one of this artist's pending requests. */
export async function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const c = await requireArtist(req);
  if (c instanceof NextResponse) return c;
  const r = await withdrawRequest(c.db, (await params).id);
  return "error" in r ? fail(409, "request_not_pending", r.error) : ok({ data: { status: "withdrawn" } });
}
