import { after } from "next/server";
import { clientFor, fail, ok, preflight, readJson } from "@/lib/api";
import { createJoin } from "@/lib/regulars-public";
import { notifyStudioOfJoin } from "@/lib/notify";

export const OPTIONS = preflight;

/**
 * POST /api/v1/regulars/join — { class_id, plan: "trial" | "monthly" | "dropin" | "pack", name, phone, email?, utr?,
 * ref_code? }. No account needed. Paid plans: pay the studio first (GET /regulars/{classId}/payment), then send the
 * UTR and the ref_code you used. The amount comes from the class. Returns { id, ref_code, amount_inr, starts_on,
 * status: "requested" }; the studio confirms or rejects. 429 after 5 requests from one phone number in an hour.
 */
export async function POST(req: Request) {
  const b = await readJson<Record<string, unknown>>(req);
  const db = await clientFor(req);
  const userId = db ? (await db.auth.getUser()).data.user?.id ?? null : null;
  // Studio logins can't join classes (their own or another studio's); joining needs a dancer account or none.
  if (db && userId) {
    const { data: p } = await db.from("profiles").select("role").eq("id", userId).maybeSingle();
    if (p?.role === "studio") return fail(403, "studio_cannot_book", "Studio accounts can't join classes. Sign out and join as a dancer.");
  }
  const r = await createJoin(b, userId);
  if (!r.ok) return fail(r.status, r.code, r.message);
  after(() => notifyStudioOfJoin(r.id));
  return ok({ id: r.id, ref_code: r.ref_code, amount_inr: r.amount_inr, starts_on: r.starts_on, status: "requested" }, 201);
}
