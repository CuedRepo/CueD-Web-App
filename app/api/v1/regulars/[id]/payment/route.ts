import { fail, ok, preflight } from "@/lib/api";
import { getJoinPayment } from "@/lib/regulars-public";

export const OPTIONS = preflight;
export const dynamic = "force-dynamic";
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/**
 * GET /api/v1/regulars/{classId}/payment — after a dancer taps Join on a paid plan: the studio's UPI ID / QR / bank
 * details and a fresh `ref_code` to put in the payment note. Send that ref_code back with POST /regulars/join.
 */
export async function GET(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const id = (await params).id;
  if (!UUID.test(id)) return fail(404, "not_found", "That class wasn't found.");
  const p = await getJoinPayment(id);
  if (!p) return fail(409, "no_payment_info", "This class can't take payments right now. Enquire with the studio on WhatsApp.");
  return ok(p);
}
