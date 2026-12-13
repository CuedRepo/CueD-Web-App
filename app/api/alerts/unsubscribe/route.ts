import { NextResponse, type NextRequest } from "next/server";
import { unsubscribe } from "@/lib/alerts-server";

export const dynamic = "force-dynamic";

/**
 * POST /api/alerts/unsubscribe?t=<token> — one-click unsubscribe (RFC 8058) for the List-Unsubscribe header on
 * alert emails, so Gmail's and other mail apps' own "Unsubscribe" button works. People tapping the link in the
 * email land on /unsubscribe instead.
 */
export async function POST(req: NextRequest) {
  const ok = await unsubscribe(req.nextUrl.searchParams.get("t") ?? "");
  return NextResponse.json({ ok }, { status: ok ? 200 : 404 });
}

/** A plain visit (someone opened the header link in a browser): send them to the page with the button. */
export function GET(req: NextRequest) {
  return NextResponse.redirect(new URL(`/unsubscribe?t=${encodeURIComponent(req.nextUrl.searchParams.get("t") ?? "")}`, req.url));
}
