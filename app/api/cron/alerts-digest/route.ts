import { NextResponse, type NextRequest } from "next/server";
import { DAILY_EMAIL_BUDGET, sendDigest, sendFollowAlerts, sendSeatAlerts } from "@/lib/alerts-server";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

/**
 * GET /api/cron/alerts-digest — the daily "new workshops" email to alert subscribers, then the follow emails, then the "almost full" emails (vercel.json runs it at about
 * 8 am IST, after the 6 am and 6:30 am imports, so imported listings are in it). Sends nothing on a day with no new
 * workshops. Vercel sends "Authorization: Bearer $CRON_SECRET"; anything else is refused.
 */
export async function GET(req: NextRequest) {
  const secret = process.env.CRON_SECRET;
  if (!secret) return NextResponse.json({ error: "CRON_SECRET is not set" }, { status: 503 });
  if (req.headers.get("authorization") !== `Bearer ${secret}`) return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  if (process.env.ALERTS_DISABLED === "true") return NextResponse.json({ skipped: "ALERTS_DISABLED" });
  const result = await sendDigest();
  // Then "new from an artist you follow" emails (migration 0045); a failure there doesn't undo the digest.
  const follows = await sendFollowAlerts().catch((e: unknown) => ({ ok: false, error: e instanceof Error ? e.message : "failed" }));
  // Then "almost full" emails (migration 0048), with what's left of the day's email quota.
  const used = result.sent + ("sent" in follows ? follows.sent : 0);
  const seats = await sendSeatAlerts(Math.max(0, DAILY_EMAIL_BUDGET - used)).catch((e: unknown) => ({ ok: false, error: e instanceof Error ? e.message : "failed" }));
  return NextResponse.json({ ...result, follows, seats }, { status: result.ok ? 200 : 500 });
}
