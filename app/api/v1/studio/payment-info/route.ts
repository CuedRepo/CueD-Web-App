import { NextResponse } from "next/server";
import { ok, fail, preflight, readJson, requireStudioOrAdmin } from "@/lib/api";
import { getPaymentInfo, savePaymentInfo } from "@/lib/regulars-server";
import { canTakePayments } from "@/lib/regulars";

export const OPTIONS = preflight;
export const dynamic = "force-dynamic";

/** GET /api/v1/studio/payment-info — the studio's UPI ID, QR and bank details for regular classes (null when none). */
export async function GET(req: Request) {
  const c = await requireStudioOrAdmin(req, new URL(req.url).searchParams.get("studio_id"));
  if (c instanceof NextResponse) return c;
  const data = await getPaymentInfo(c.db, c.studioId);
  return ok({ data, can_take_payments: canTakePayments(data) });
}

/**
 * PUT /api/v1/studio/payment-info — replace them all: { payee_name?, upi_id?, qr_url? (an upload from
 * POST /studio/uploads, kind "photo"), bank_account_name?, bank_account_no?, bank_account_no_confirm?, bank_ifsc? }.
 * Empty or missing fields are cleared.
 */
export async function PUT(req: Request) {
  const b = await readJson<Record<string, unknown>>(req);
  const c = await requireStudioOrAdmin(req, b.studio_id);
  if (c instanceof NextResponse) return c;
  const r = await savePaymentInfo(c.db, c.studioId, b, c.admin);
  if ("error" in r) return fail(r.status, r.code, r.error);
  return ok({ data: r.data, can_take_payments: canTakePayments(r.data) });
}
