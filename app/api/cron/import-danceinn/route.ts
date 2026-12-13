import { NextResponse, type NextRequest } from "next/server";
import { revalidatePath } from "next/cache";
import { importDanceInn, importRtribe } from "@/lib/import-runner";
import { focusPosters } from "@/lib/poster-focus-run";

export const dynamic = "force-dynamic";
// Dance Inn: one schedule page, then one payment page per artist (about 10), under a second apart. Rtribe: one JSON list. Then faces
// on new posters with the time left (lib/poster-focus-run.ts).
export const maxDuration = 60;

/**
 * GET /api/cron/import-danceinn — the daily import of Dance Inn Bangalore's workshops, then Rtribe's (vercel.json runs
 * it at 6:30 am IST; Rtribe shares this cron rather than adding another). Vercel sends "Authorization: Bearer
 * $CRON_SECRET"; anything else is refused. One studio failing doesn't stop the other.
 */
export async function GET(req: NextRequest) {
  const secret = process.env.CRON_SECRET;
  if (!secret) return NextResponse.json({ error: "CRON_SECRET is not set" }, { status: 503 });
  if (req.headers.get("authorization") !== `Bearer ${secret}`) return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  const started = Date.now();
  const danceinn = await importDanceInn();
  const rtribe = await importRtribe();
  const faces = await focusPosters(started + 55_000);
  // Faces may be found on any studio's posters, so refresh every page.
  if (danceinn.ok || rtribe.ok || faces.looked) revalidatePath("/", "layout");
  return NextResponse.json({ danceinn, rtribe, faces }, { status: danceinn.ok && rtribe.ok ? 200 : 500 });
}
