import { NextResponse, type NextRequest } from "next/server";
import { getAdminSupabase } from "@/lib/admin";
import { listingsTokenOk, runPull } from "@/lib/manual-listings-server";

export const dynamic = "force-dynamic";

/**
 * POST /api/admin/listings/pull?apply=1 with `Authorization: Bearer $LISTINGS_TOKEN` and a pull as the JSON body
 * (lib/manual-listings.ts). Without apply it only checks: each class comes back as new, listed, different or
 * new_studio. With apply=1 the new ones are added. For adding workshops that studios post on Instagram before their
 * own site; the same as Admin → Imports → "Add from an Instagram pull".
 */
export async function POST(req: NextRequest) {
  if (!listingsTokenOk(req.headers.get("authorization"))) return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  const db = getAdminSupabase();
  if (!db) return NextResponse.json({ error: "no database" }, { status: 500 });
  let body: unknown;
  try { body = await req.json(); } catch { return NextResponse.json({ error: "body must be JSON" }, { status: 400 }); }
  const r = await runPull(db, body, req.nextUrl.searchParams.get("apply") === "1");
  return NextResponse.json(r, { status: r.ok ? 200 : 500 });
}
