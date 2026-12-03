import { NextResponse } from "next/server";
import { fail, ok, preflight, readJson, requireStudio } from "@/lib/api";
import { revalidatePath } from "next/cache";
import { checkInMessage, parseTicketCode, type CheckInResult } from "@/lib/tickets";

export const OPTIONS = preflight;

/**
 * POST /api/v1/studio/check-in  { code, undo? }
 * 200 { status: "ok" | "already_checked_in", ... } on success; 403 not_your_studio, 409 not_confirmed, too_early (check-in opens 4 hours before the start) or too_late (closed once the workshop has ended), 404 not_found.
 * The QR encodes https://www.getcued.in/t/{code}; apps can send that URL or just the code.
 */
export async function POST(req: Request) {
  const c = await requireStudio(req);
  if (c instanceof NextResponse) return c;
  const b = await readJson<{ code: string; undo: boolean }>(req);
  const code = parseTicketCode(b.code);
  if (!code) return fail(400, "invalid_code", "That doesn't look like a cueD ticket code.");
  const undo = b.undo === true;
  const { data, error } = await c.db.rpc("check_in_ticket", { p_code: code, p_undo: undo }).maybeSingle();
  if (error) return fail(500, "check_in_failed", error.message);
  const r = (data ?? { status: "not_found" }) as CheckInResult;
  const message = checkInMessage(r, undo);
  if (r.status === "not_found") return fail(404, "not_found", message);
  if (r.status === "not_your_studio") return fail(403, "not_your_studio", message);
  if (r.status === "not_confirmed") return fail(409, "not_confirmed", message);
  if (r.status === "too_early") return fail(409, "too_early", message);
  if (r.status === "too_late") return fail(409, "too_late", message);
  // The dashboard's Check-in and Registrations tabs show the new time.
  if (r.status === "ok") revalidatePath("/dashboard", "layout");
  return ok({ status: r.status, booking_id: r.booking_id, name: r.name, workshop_id: r.workshop_id, checked_in_at: r.checked_in_at, message });
}
