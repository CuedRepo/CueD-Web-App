import { ok, preflight } from "@/lib/api";
import { getAdminSupabase } from "@/lib/admin";
import { provider, testBookingsAllowed } from "@/lib/bookings";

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
  const payments = provider === "cashfree"
    ? Boolean(process.env.CASHFREE_APP_ID && process.env.CASHFREE_SECRET_KEY)
    : Boolean(process.env.RAZORPAY_KEY_ID && process.env.RAZORPAY_KEY_SECRET);
  const body = {
    status: database === "error" ? "degraded" : "ok",
    database, workshops,
    auth: Boolean(process.env.NEXT_PUBLIC_SUPABASE_URL && process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY),
    payments: { provider, configured: payments, live_keys: Boolean(process.env.RAZORPAY_KEY_ID?.startsWith("rzp_live_")), webhook_secret: Boolean(process.env.RAZORPAY_WEBHOOK_SECRET), test_bookings_allowed: testBookingsAllowed },
    email: Boolean(process.env.RESEND_API_KEY),
    site_url: process.env.NEXT_PUBLIC_SITE_URL ?? null,
    time: new Date().toISOString(),
  };
  return ok(body, database === "error" ? 503 : 200);
}
