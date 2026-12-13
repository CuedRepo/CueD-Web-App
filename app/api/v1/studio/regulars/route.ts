import { NextResponse } from "next/server";
import { fail, ok, preflight, readJson, requireStudioOrAdmin } from "@/lib/api";
import { listRegularClasses, saveRegularClass } from "@/lib/regulars-server";
import { REGULAR_MAX } from "@/lib/regulars";

export const OPTIONS = preflight;
export const dynamic = "force-dynamic";
const NEEDS_MIGRATION = "Regulars need migration 0038 first.";

/**
 * GET /api/v1/studio/regulars — this studio's regular classes in order (paused ones too), each with `slots`
 * ([{ weekday, starts, duration_minutes }], weekday 0 = Monday, Bengaluru time). Admin: ?studio_id=
 */
export async function GET(req: Request) {
  const c = await requireStudioOrAdmin(req, new URL(req.url).searchParams.get("studio_id"));
  if (c instanceof NextResponse) return c;
  const classes = await listRegularClasses(c.db, c.studioId);
  if (!classes) return fail(503, "not_ready", NEEDS_MIGRATION);
  return ok({ data: classes, max: REGULAR_MAX });
}

/**
 * POST /api/v1/studio/regulars — add a class: { title, style, price_monthly_inr, slots: [...], level?, age_group?,
 * teacher_id?, teacher_name?, hall_id?, description?, capacity?, price_dropin_inr?, trial_price_inr? (0 = free trial),
 * pack_classes?, pack_price_inr?, starts_on?, ends_on?, status? }.
 */
export async function POST(req: Request) {
  const b = await readJson<Record<string, unknown>>(req);
  const c = await requireStudioOrAdmin(req, b.studio_id);
  if (c instanceof NextResponse) return c;
  const r = await saveRegularClass(c.db, c.studioId, b);
  if ("error" in r) return fail(r.status, r.code, r.error);
  const data = (await listRegularClasses(c.db, c.studioId))?.find((x) => x.id === r.id) ?? { id: r.id };
  return ok({ data }, 201);
}
