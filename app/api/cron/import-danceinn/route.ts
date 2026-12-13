import { NextResponse, type NextRequest } from "next/server";
import { revalidatePath } from "next/cache";
import { importDanceInn } from "@/lib/import-runner";

export const dynamic = "force-dynamic";
// One schedule page, then one payment page per artist (about 10), under a second apart.
export const maxDuration = 60;

/**
 * GET /api/cron/import-danceinn — the daily import of Dance Inn Bangalore's workshops (vercel.json runs it at 6:30 am
 * IST). Vercel sends "Authorization: Bearer $CRON_SECRET"; anything else is refused.
 */
export async function GET(req: NextRequest) {
  const secret = process.env.CRON_SECRET;
  if (!secret) return NextResponse.json({ error: "CRON_SECRET is not set" }, { status: 503 });
  if (req.headers.get("authorization") !== `Bearer ${secret}`) return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  const result = await importDanceInn();
  if (result.ok) { revalidatePath("/"); revalidatePath("/studios/dance-inn"); }
  return NextResponse.json(result, { status: result.ok ? 200 : 500 });
}
