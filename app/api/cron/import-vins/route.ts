import { NextResponse, type NextRequest } from "next/server";
import { revalidatePath } from "next/cache";
import { importVins } from "@/lib/import-runner";
import { focusPosters } from "@/lib/poster-focus-run";

export const dynamic = "force-dynamic";
// About 20 event pages, under a second apart; then faces on new posters with the time left (lib/poster-focus-run.ts).
export const maxDuration = 60;

/**
 * GET /api/cron/import-vins — the daily import of Vins Dance Co's workshops (vercel.json runs it at 6:00 am IST, plus
 * about 12:30 pm and 6:30 pm IST on Saturdays and Sundays, when studios post the most).
 * Vercel sends "Authorization: Bearer $CRON_SECRET"; anything else is refused. Set CRON_SECRET in Vercel.
 */
export async function GET(req: NextRequest) {
  const secret = process.env.CRON_SECRET;
  if (!secret) return NextResponse.json({ error: "CRON_SECRET is not set" }, { status: 503 });
  if (req.headers.get("authorization") !== `Bearer ${secret}`) return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  const started = Date.now();
  const result = await importVins();
  const faces = await focusPosters(started + 55_000);
  // Faces may be found on any studio's posters, so refresh every page.
  if (result.ok || faces.looked) revalidatePath("/", "layout");
  return NextResponse.json({ ...result, faces }, { status: result.ok ? 200 : 500 });
}
