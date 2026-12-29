import { NextResponse, type NextRequest } from "next/server";
import { getAdminSupabase } from "@/lib/admin";
import { cleanTag, LINK_EVENT_KINDS, type LinkEventKind } from "@/lib/link-source";

export const dynamic = "force-dynamic";

const BOT = /bot|crawl|spider|preview|facebookexternalhit|headless|lighthouse|curl|wget|python|node-fetch/i;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/**
 * POST /api/track {kind, source, campaign?, workshop_id?, studio_slug?}: one anonymous link event (see 0052). Nothing
 * about the person is stored: no IP, no cookie, no user id. Always answers 204, so a failure never shows on the page.
 */
export async function POST(req: NextRequest) {
  const none = new NextResponse(null, { status: 204 });
  if (BOT.test(req.headers.get("user-agent") ?? "")) return none;
  const db = getAdminSupabase();
  if (!db) return none;
  let b: Record<string, unknown>;
  try { b = (await req.json()) as Record<string, unknown>; } catch { return none; }
  const kind = b.kind as LinkEventKind;
  const source = cleanTag(b.source, 60);
  if (!LINK_EVENT_KINDS.includes(kind) || !source) return none;
  const workshop_id = typeof b.workshop_id === "string" && UUID.test(b.workshop_id) ? b.workshop_id : null;
  const { error } = await db.from("link_events").insert({ kind, source, campaign: cleanTag(b.campaign, 80), workshop_id, studio_slug: cleanTag(b.studio_slug, 80) });
  if (error && error.code !== "42P01") console.error("[track] insert failed:", error.code, error.message);
  return none;
}
