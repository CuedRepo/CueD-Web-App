import { NextResponse, type NextRequest } from "next/server";
import { revalidatePath } from "next/cache";
import { importDanceInn, importDna, importGoodMove, importManifest, importRtribe } from "@/lib/import-runner";
import { focusPosters } from "@/lib/poster-focus-run";

export const dynamic = "force-dynamic";
// Dance Inn: one schedule page, then one payment page per artist (about 10), under a second apart (about 15 s).
// Rtribe, Good Move and Manifest: one JSON list each. DNA: one YoActiv list and one request per event. Then faces on new posters with the time
// left (lib/poster-focus-run.ts).
export const maxDuration = 60;

/**
 * GET /api/cron/import-danceinn — the daily import of Dance Inn Bangalore's workshops, then Rtribe's, DNA's, Good Move's and Manifest's
 * (vercel.json runs it at 6:30 am IST, plus about 1 pm and 7 pm IST on Saturdays and Sundays; the others share this
 * cron rather than adding more). Vercel sends
 * "Authorization: Bearer $CRON_SECRET"; anything else is refused. One studio failing doesn't stop the others.
 */
export async function GET(req: NextRequest) {
  const secret = process.env.CRON_SECRET;
  if (!secret) return NextResponse.json({ error: "CRON_SECRET is not set" }, { status: 503 });
  if (req.headers.get("authorization") !== `Bearer ${secret}`) return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  const started = Date.now();
  const danceinn = await importDanceInn();
  const rtribe = await importRtribe();
  const dna = await importDna();
  const goodmove = await importGoodMove();
  const manifest = await importManifest();
  const faces = await focusPosters(started + 55_000);
  // Faces may be found on any studio's posters, so refresh every page.
  if (danceinn.ok || rtribe.ok || dna.ok || goodmove.ok || manifest.ok || faces.looked) revalidatePath("/", "layout");
  return NextResponse.json({ danceinn, rtribe, dna, goodmove, manifest, faces }, { status: danceinn.ok && rtribe.ok && dna.ok && goodmove.ok && manifest.ok ? 200 : 500 });
}
