import "server-only";
import { getAdminSupabase } from "./admin";
import { istDay } from "./format";
import { avgFillPercent } from "./analytics";
import { USER_ROLES } from "./supabase";

export type Overview = {
  generated_at: string;
  fee_percent: number;
  totals: { live_workshops: number; workshops: number; bookings: number; booked_value_inr: number; platform_earnings_inr: number; convenience_fees_inr: number; dancers: number; dancer_accounts: number; studios: number;
    /** Bookings confirmed with no money taken online (test bookings, "pay at studio"). Never part of earnings. */
    test_bookings: number; test_bookings_value_inr: number };
  by_platform: { web: number; android: number; ios: number };
  signups_by_platform: { web: number; android: number; ios: number };
  last_14_days: { day: string; bookings: number; value_inr: number }[];
  studios: { id: string; name: string; live_workshops: number; bookings: number; revenue_inr: number; platform_earnings_inr: number; avg_fill_percent: number | null; interested: number; payouts_linked: boolean; has_login: boolean }[];
  top_artists: { name: string; bookings: number; revenue_inr: number; styles: string[] }[];
  /** Newest paid and test bookings (test = taken while payments are off, no money moved). */
  recent_bookings: { id: string; name: string; age: number | null; amount_inr: number; source: string; status: string; created_at: string; workshop: string; artist: string; studio: string }[];
};

type B = { id: string; name: string; age: number | null; email: string; amount_inr: number; fee_inr: number | null; status: string; source: string | null; created_at: string; studio_id: string; workshop_id: string };
type W = { id: string; title: string; studio_id: string; choreographer_name: string; style: string; status: string; starts_at: string; capacity: number | null; seats_filled: number };

/** Whole-platform numbers for the site admin. Reads with the service role; callers must check the admin role first. */
export async function getOverview(): Promise<Overview | null> {
  const db = getAdminSupabase();
  if (!db) return null;
  const fee = Number(process.env.PLATFORM_FEE_PERCENT ?? 0);
  const [bk, ws, st, stats, prof] = await Promise.all([
    db.from("bookings").select("id, name, age, email, amount_inr, fee_inr, status, source, created_at, studio_id, workshop_id").in("status", ["paid", "test"]).order("created_at", { ascending: false }).limit(20000),
    db.from("workshops").select("id, title, studio_id, choreographer_name, style, status, starts_at, capacity, seats_filled"),
    db.from("studios").select("id, name, payout_account_id, login_email"),
    db.from("workshop_stats").select("workshop_id, interested"),
    db.from("profiles").select("role, signup_source"),
  ]);
  const allBookings = (bk.data ?? []) as B[], workshops = (ws.data ?? []) as W[];
  // Money and counts use paid bookings only; test bookings show in the recent list, marked.
  const bookings = allBookings.filter((b) => b.status === "paid");
  const studios = (st.data ?? []) as { id: string; name: string; payout_account_id: string | null; login_email: string | null }[];
  const interest = new Map((stats.data ?? []).map((r) => [r.workshop_id as string, Number(r.interested) || 0]));
  const profiles = (prof.data ?? []) as { role: string; signup_source: string | null }[];
  const wById = new Map(workshops.map((w) => [w.id, w]));
  const now = Date.now();
  const live = workshops.filter((w) => w.status === "approved" && Date.parse(w.starts_at) >= now);
  const value = bookings.reduce((n, b) => n + b.amount_inr, 0);
  const plat = { web: 0, android: 0, ios: 0 } as Overview["by_platform"];
  bookings.forEach((b) => { const k = (b.source ?? "web") as keyof typeof plat; plat[k in plat ? k : "web"]++; });
  const signups = { web: 0, android: 0, ios: 0 } as Overview["signups_by_platform"];
  profiles.filter((p) => USER_ROLES.includes(p.role)).forEach((p) => { const k = (p.signup_source ?? "web") as keyof typeof signups; signups[k in signups ? k : "web"]++; });

  const days: Overview["last_14_days"] = [];
  const today = istDay(new Date().toISOString());
  for (let i = 13; i >= 0; i--) {
    const d = new Date(`${today}T00:00:00+05:30`); d.setUTCDate(d.getUTCDate() - i);
    days.push({ day: istDay(d.toISOString()), bookings: 0, value_inr: 0 });
  }
  const dayIdx = new Map(days.map((d, i) => [d.day, i]));
  bookings.forEach((b) => { const i = dayIdx.get(istDay(b.created_at)); if (i != null) { days[i].bookings++; days[i].value_inr += b.amount_inr; } });

  const studioRows = studios.map((s) => {
    const mine = bookings.filter((b) => b.studio_id === s.id), up = live.filter((w) => w.studio_id === s.id);
    const revenue = mine.reduce((n, b) => n + b.amount_inr, 0);
    return {
      id: s.id, name: s.name, live_workshops: up.length, bookings: mine.length, revenue_inr: revenue,
      platform_earnings_inr: Math.round((revenue * fee) / 100),
      avg_fill_percent: avgFillPercent(up),
      interested: up.reduce((n, w) => n + (interest.get(w.id) ?? 0), 0),
      payouts_linked: Boolean(s.payout_account_id), has_login: Boolean(s.login_email),
    };
  }).sort((a, b) => b.revenue_inr - a.revenue_inr);

  const artists = new Map<string, { bookings: number; revenue_inr: number; styles: Set<string> }>();
  bookings.forEach((b) => {
    const w = wById.get(b.workshop_id); if (!w) return;
    const a = artists.get(w.choreographer_name) ?? { bookings: 0, revenue_inr: 0, styles: new Set<string>() };
    a.bookings++; a.revenue_inr += b.amount_inr; a.styles.add(w.style); artists.set(w.choreographer_name, a);
  });
  const sName = new Map(studios.map((s) => [s.id, s.name]));

  return {
    generated_at: new Date().toISOString(),
    fee_percent: fee,
    totals: {
      live_workshops: live.length, workshops: workshops.length, bookings: bookings.length, booked_value_inr: value,
      platform_earnings_inr: Math.round((value * fee) / 100),
      convenience_fees_inr: bookings.reduce((n, b) => n + (b.fee_inr ?? 0), 0),
      dancers: new Set(bookings.map((b) => b.email.toLowerCase())).size,
      dancer_accounts: profiles.filter((p) => USER_ROLES.includes(p.role)).length,
      studios: studios.length,
      test_bookings: allBookings.filter((b) => b.status === "test").length,
      test_bookings_value_inr: allBookings.filter((b) => b.status === "test").reduce((n, b) => n + b.amount_inr, 0),
    },
    by_platform: plat,
    signups_by_platform: signups,
    last_14_days: days,
    studios: studioRows,
    top_artists: [...artists.entries()].sort((a, b) => b[1].bookings - a[1].bookings).slice(0, 8).map(([name, a]) => ({ name, bookings: a.bookings, revenue_inr: a.revenue_inr, styles: [...a.styles] })),
    recent_bookings: allBookings.slice(0, 10).map((b) => {
      const w = wById.get(b.workshop_id);
      return { id: b.id, name: b.name, age: b.age, amount_inr: b.amount_inr, source: b.source ?? "web", status: b.status, created_at: b.created_at, workshop: w?.title ?? "", artist: w?.choreographer_name ?? "", studio: sName.get(b.studio_id) ?? "" };
    }),
  };
}

export type DancerAccount = { id: string; email: string | null; full_name: string | null; phone: string | null; auth_provider: string | null; signup_source: string | null; created_at: string | null };

/**
 * Newest dancer accounts with their sign-in email (filled by migration 0010).
 * Returns null when that migration hasn't been run yet, so the admin page can say so.
 */
export async function getDancerAccounts(limit = 200): Promise<DancerAccount[] | null> {
  const db = getAdminSupabase();
  if (!db) return null;
  const { data, error } = await db
    .from("profiles")
    .select("id, email, full_name, phone, auth_provider, signup_source, created_at")
    .in("role", USER_ROLES)
    .order("created_at", { ascending: false })
    .limit(limit);
  if (error) return null;
  return data as DancerAccount[];
}
