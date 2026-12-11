import { NextResponse, type NextRequest } from "next/server";
import { revalidatePath } from "next/cache";
import { importVins } from "@/lib/import-runner";

export const dynamic = "force-dynamic";
// About 20 event pages, under a second apart.
export const maxDuration = 60;

/**
 * GET /api/cron/import-vins — the daily import of Vins Dance Co's workshops (vercel.json runs it at 6:00 am IST).
 * Vercel sends "Authorization: Bearer $CRON_SECRET"; anything else is refused. Set CRON_SECRET in Vercel.
 */
export async function GET(req: NextRequest) {
  const secret = process.env.CRON_SECRET;
  if (!secret) return NextResponse.json({ error: "CRON_SECRET is not set" }, { status: 503 });
  if (req.headers.get("authorization") !== `Bearer ${secret}`) return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  const result = await importVins();
  if (result.ok) { revalidatePath("/"); revalidatePath("/studios/vins-dance-co"); }
  return NextResponse.json(result, { status: result.ok ? 200 : 500 });
}
