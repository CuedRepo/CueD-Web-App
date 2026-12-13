import { ok, preflight } from "@/lib/api";
import { getPublicRegulars } from "@/lib/regulars-public";

export const OPTIONS = preflight;
export const dynamic = "force-dynamic";

/**
 * GET /api/v1/regulars — weekly classes dancers can see, grouped by studio: { data: [{ studio, payments, classes }] }.
 * `payments` false = paid plans can't be joined yet (free trials can). ?studio=<slug> for one studio.
 */
export async function GET(req: Request) {
  const slug = new URL(req.url).searchParams.get("studio") ?? undefined;
  return ok({ data: await getPublicRegulars(slug) });
}
