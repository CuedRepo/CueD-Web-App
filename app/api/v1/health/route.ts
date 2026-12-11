import { ok, preflight } from "@/lib/api";
import { getAdminSupabase } from "@/lib/admin";
import { provider, testBookingsAllowed } from "@/lib/bookings";
import { anonClient } from "@/lib/auth";
import { WORKSHOP_FIELDS } from "@/lib/data";

export const OPTIONS = preflight;
export const dynamic = "force-dynamic";

/**
 * GET /api/v1/health — is everything connected? Safe to call from an uptime monitor.
 * Says which parts are configured and whether the database answers; never returns keys.
 */
export async function GET() {
  const db = getAdminSupabase();
  let database: "ok" | "error" | "not_configured" = "not_configured";
  let workshops: number | null = null;
  if (db) {
    const { count, error } = await db.from("workshops").select("id", { count: "exact", head: true });
    database = error ? "error" : "ok";
    workshops = error ? null : count;
  }
  // The same reads the home page makes as a signed-out visitor. Error messages never contain keys.
  let public_read: Record<string, string> | "ok" | "not_configured" = "not_configured";
  if (process.env.NEXT_PUBLIC_SUPABASE_URL && process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY) {
    const anon = anonClient();
    const checks = await Promise.all([
      anon.from("workshops").select(WORKSHOP_FIELDS).limit(1),
      anon.from("studios").select("id, slug, name, area, instagram, website, description, address, lat, lng").limit(1),
      anon.from("workshop_stats").select("workshop_id, interested, trending").limit(1),
    ]);
    const failed: Record<string, string> = {};
    ["workshops", "studios", "workshop_stats"].forEach((name, i) => {
      const e = checks[i].error;
      if (e) failed[name] = [e.code, e.message, e.hint].filter(Boolean).join(" | ");
    });
    public_read = Object.keys(failed).length ? failed : "ok";
  }
  const payments = provider === "cashfree"
    ? Boolean(process.env.CASHFREE_APP_ID && process.env.CASHFREE_SECRET_KEY)
    : Boolean(process.env.RAZORPAY_KEY_ID && process.env.RAZORPAY_KEY_SECRET);
  const body = {
    status: database === "error" || (public_read !== "ok" && public_read !== "not_configured") ? "degraded" : "ok",
    database, workshops, public_read,
    auth: Boolean(process.env.NEXT_PUBLIC_SUPABASE_URL && process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY),
    payments: { provider, configured: payments, live_keys: Boolean(process.env.RAZORPAY_KEY_ID?.startsWith("rzp_live_")), webhook_secret: Boolean(process.env.RAZORPAY_WEBHOOK_SECRET), test_bookings_allowed: testBookingsAllowed },
    email: Boolean(process.env.RESEND_API_KEY),
    imports: { cron_secret: Boolean(process.env.CRON_SECRET), disabled: process.env.IMPORTS_DISABLED === "true" },
    site_url: process.env.NEXT_PUBLIC_SITE_URL ?? null,
    time: new Date().toISOString(),
  };
  return ok(body, database === "error" ? 503 : 200);
}
