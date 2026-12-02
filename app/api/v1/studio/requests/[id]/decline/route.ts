import { NextResponse, after } from "next/server";
import { fail, ok, preflight, readJson, requireStudio } from "@/lib/api";
import { declineRequest } from "@/lib/requests-server";
import { notifyArtistOfReply } from "@/lib/notify";

export const OPTIONS = preflight;

/** POST /api/v1/studio/requests/{id}/decline — { reply } (required, up to 300 characters; the artist sees it). */
export async function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const c = await requireStudio(req);
  if (c instanceof NextResponse) return c;
  const id = (await params).id;
  const b = await readJson<{ reply: string }>(req);
  const r = await declineRequest(c.db, id, typeof b.reply === "string" ? b.reply : "");
  if ("error" in r) return fail(/reason/.test(r.error) ? 400 : 409, /reason/.test(r.error) ? "reply_required" : "request_not_pending", r.error);
  after(() => notifyArtistOfReply(id));
  return ok({ data: { status: "declined" } });
}
