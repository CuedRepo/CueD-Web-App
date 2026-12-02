import { NextResponse } from "next/server";
import { ok, preflight, requireAdmin } from "@/lib/api";
import { getApplicationsForAdmin } from "@/lib/artist-accounts";

export const OPTIONS = preflight;
export const dynamic = "force-dynamic";

/**
 * GET /api/v1/admin/artist-applications — pending applications, oldest first, each with `login_email`, the claimed
 * artist (`claim`), `email_matches` and possible existing records (`matches`, each with `why`). Site admin only.
 */
export async function GET(req: Request) {
  const c = await requireAdmin(req);
  if (c instanceof NextResponse) return c;
  return ok({ data: await getApplicationsForAdmin() });
}
