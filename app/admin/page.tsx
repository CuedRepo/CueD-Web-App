import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { getSupabase, getViewer } from "@/lib/supabase";
import { getAllWorkshopsForAdmin, getStudioPhotos, getTeachers } from "@/lib/data";
import { GalleryEditor } from "@/components/GalleryEditor";
import { normalizeProfile } from "@/lib/studio-profile";
import { StudioProfileFields } from "@/components/StudioProfileFields";
import { TeachersEditor } from "@/components/TeachersEditor";
import { fmtDay, istDay, workshopLine } from "@/lib/format";
import { gradient } from "@/lib/styles";
import { getDancerAccounts, getOverview } from "@/lib/admin-stats";
import Link from "next/link";
import { getAdminSupabase } from "@/lib/admin";
import { testBookingsAllowed } from "@/lib/bookings";
import { payStatus } from "@/lib/pay-status";
import { normalizePolicy } from "@/lib/policy";
import { parseCouponForm } from "@/lib/coupon-input";
import { couponStatus, offerText } from "@/lib/coupons";
import { PolicyEditor } from "@/components/PolicyEditor";
import { StatusPill } from "@/components/StatusPill";
import { getStudiosForAdmin, parseLocation, setStudioLogin, slugify } from "@/lib/admin-studios";

const inr = (n: number) => `₹${n.toLocaleString("en-IN")}`;
const pct = (a: number, b: number) => (b ? Math.round((a / b) * 100) : 0);
const SRC: Record<string, string> = { web: "Website", android: "Android app", ios: "iOS app" };
const VIA: Record<string, string> = { google: "Google", apple: "Apple", email: "Email code", phone: "Phone code" };

export const dynamic = "force-dynamic";
export const metadata = { title: "Admin · cueD" };

async function setStatus(formData: FormData) {
  "use server";
  const { profile } = await getViewer();
  if (profile?.role !== "admin") redirect("/login?as=admin");
  // Service-role client, like the studio actions: the admin check is done above. With the signed-in
  // client, row security could reject the update without an error, so Show/Hide did nothing.
  const db = getAdminSupabase() ?? (await getSupabase());
  if (!db) redirect("/admin?listing=failed#listings");
  const status = formData.get("status") === "approved" ? "approved" : "rejected";
  const { data, error } = await db.from("workshops").update({ status }).eq("id", String(formData.get("id"))).select("id");
  revalidatePath("/admin");
  revalidatePath("/");
  if (error || !data?.length) redirect("/admin?listing=failed#listings");
}

async function signOutEverywhere() {
  "use server";
  const supabase = await getSupabase();
  await supabase?.auth.signOut({ scope: "global" });
  redirect("/login?as=admin");
}

/** Adds a studio, or saves one's details (including the private booking email and payout account). */
/** Admin: create a coupon for any studio (all of that studio's workshops). */
async function adminCreateCoupon(formData: FormData) {
  "use server";
  const supabase = await getSupabase();
  const { user, profile } = await getViewer();
  if (!supabase || profile?.role !== "admin") redirect("/login?as=admin");
  const studioId = String(formData.get("studio_id") ?? "");
  formData.set("scope", "all");
  const parsed = parseCouponForm(formData, []);
  if (!studioId) redirect(`/admin?coupon_err=${encodeURIComponent("Pick a studio.")}#coupons`);
  if (!parsed.ok) redirect(`/admin?coupon_err=${encodeURIComponent(parsed.error)}#coupons`);
  const { error } = await supabase.from("coupons").insert({ ...parsed.row, studio_id: studioId, created_by: user?.id ?? null });
  revalidatePath("/admin");
  if (error) redirect(`/admin?coupon_err=${encodeURIComponent(error.code === "23505" ? "That studio already has a code with that name." : "Couldn't save the code.")}#coupons`);
  redirect("/admin?coupon=added#coupons");
}

/** Admin: pause or resume any coupon. */
async function adminToggleCoupon(formData: FormData) {
  "use server";
  const supabase = await getSupabase();
  const { profile } = await getViewer();
  if (!supabase || profile?.role !== "admin") redirect("/login?as=admin");
  const active = formData.get("op") === "resume";
  await supabase.from("coupons").update({ active }).eq("id", String(formData.get("id") ?? ""));
  revalidatePath("/admin");
  redirect(`/admin?coupon=${active ? "resumed" : "paused"}#coupons`);
}

async function saveStudio(formData: FormData) {
  "use server";
  const { profile } = await getViewer();
  const db = getAdminSupabase();
  if (profile?.role !== "admin") redirect("/login?as=admin");
  if (!db) redirect("/admin?studio=config#studios");
  const s = (k: string) => String(formData.get(k) ?? "").trim();
  const id = s("id");
  const name = s("name").slice(0, 80);
  if (!name) redirect("/admin?studio=name#studios");
  const loc = s("location") ? parseLocation(s("location")) : null;
  if (s("location") && !loc) redirect("/admin?studio=location#studios");
  const email = s("notify_email").toLowerCase();
  if (email && !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) redirect("/admin?studio=email#studios");
  const website = s("website");
  const fields = {
    name, area: s("area") || null, address: s("address") || null, lat: loc?.lat ?? null, lng: loc?.lng ?? null,
    instagram: s("instagram").replace(/^@/, "").replace(/^https?:\/\/(www\.)?instagram\.com\//, "").replace(/\/.*$/, "") || null,
    website: /^https?:\/\/\S+$/.test(website) ? website : null,
    notify_email: email || null, payout_account_id: s("payout_account_id") || null,
    ...normalizePolicy(formData.get("refund_policy_preset"), formData.get("refund_policy")),
  };
  // Profile fields are only on the edit form; adding a studio leaves them empty.
  let profileFields = {};
  if (id) {
    const p = normalizeProfile((k) => (k === "facilities" ? formData.getAll(k) : formData.get(k)));
    const { data: cur } = await db.from("studios").select("google_rating, google_review_count, rating_updated_at").eq("id", id).maybeSingle();
    const changed = cur?.google_rating == null ? p.google_rating != null : Number(cur.google_rating) !== p.google_rating || cur.google_review_count !== p.google_review_count;
    profileFields = { ...p, rating_updated_at: p.google_rating == null ? null : changed ? istDay(new Date()) : cur?.rating_updated_at ?? null };
  }
  // Adding a studio can also create its login in the same step.
  const loginEmail = id ? "" : s("login_email").toLowerCase();
  if (loginEmail && !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(loginEmail)) redirect("/admin?studio=login-email#studios");
  const { data: saved, error } = id
    ? await db.from("studios").update({ ...fields, ...profileFields }).eq("id", id).select("id").maybeSingle()
    : await db.from("studios").insert({ ...fields, slug: slugify(name) || `studio-${Date.now()}`, city_id: "bengaluru" }).select("id").maybeSingle();
  revalidatePath("/");
  revalidatePath("/studios");
  if (error) redirect(`/admin?studio=${error.code === "23505" ? "dupe" : "failed"}#studios`);
  if (loginEmail && saved) {
    const r = await setStudioLogin(saved.id as string, loginEmail);
    // The studio is added either way; a login problem is reported so it can be retried from the studio's row.
    redirect(r.ok ? `/admin?studio=added&login=${encodeURIComponent(r.name)}#studios` : `/admin?studio=login-${r.error}#studios`);
  }
  redirect(`/admin?studio=${id ? "saved" : "added"}#studios`);
}

async function studioLogin(formData: FormData) {
  "use server";
  const { profile } = await getViewer();
  if (profile?.role !== "admin") redirect("/login?as=admin");
  const r = await setStudioLogin(String(formData.get("id") ?? ""), String(formData.get("login_email") ?? ""));
  redirect(r.ok ? `/admin?login=${encodeURIComponent(r.name)}#studios` : `/admin?studio=login-${r.error}#studios`);
}

const STUDIO_MSG: Record<string, string> = {
  saved: "Studio saved.", added: "Studio added. It shows on the site straight away.",
  name: "Give the studio a name.", location: "Map pin should look like 12.9352, 77.6245, or be a Google Maps link with the pin in it.",
  email: "That booking email doesn't look right.", dupe: "A studio with that name already exists.", failed: "Couldn't save the studio. Try again.",
  config: "Add SUPABASE_SERVICE_ROLE_KEY in Vercel to manage studios.",
  "login-email": "Enter a valid login email.", "login-taken": "That email already has a cueD account (user, admin or another studio). Use a different email.",
  "login-failed": "Couldn't set up the login. Try again.", "login-missing": "Studio not found.", "login-config": "Add SUPABASE_SERVICE_ROLE_KEY in Vercel to create logins.",
};

export default async function AdminPage({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const sp = await searchParams;
  const { profile } = await getViewer();
  if (profile?.role !== "admin") redirect("/login?as=admin");
  const [all, o, dancers, studioRows] = await Promise.all([getAllWorkshopsForAdmin(), getOverview(), getDancerAccounts(), getStudiosForAdmin()]);
  const [allTeachers, allPhotos] = await Promise.all([getTeachers(), getStudioPhotos()]);
  // Every coupon across studios, with confirmed uses and total discount given.
  const adminDb = getAdminSupabase();
  const [{ data: couponData }, { data: redemptionData }] = adminDb
    ? await Promise.all([
        adminDb.from("coupons").select("id, studio_id, code, kind, value, max_discount_inr, min_order_inr, valid_from, valid_until, max_uses, active, created_at").order("created_at", { ascending: false }),
        adminDb.from("coupon_redemptions").select("coupon_id, discount_inr"),
      ])
    : [{ data: [] }, { data: [] }];
  const allCoupons = (couponData ?? []) as { id: string; studio_id: string; code: string; kind: string; value: number; max_discount_inr: number | null; min_order_inr: number | null; valid_from: string | null; valid_until: string | null; max_uses: number | null; active: boolean }[];
  const couponUses = new Map<string, { n: number; inr: number }>();
  for (const r of redemptionData ?? []) {
    const u = couponUses.get(r.coupon_id as string) ?? { n: 0, inr: 0 };
    couponUses.set(r.coupon_id as string, { n: u.n + 1, inr: u.inr + (r.discount_inr as number) });
  }
  const studioName = new Map(studioRows.map((st) => [st.id, st.name]));
  // Checked-in dancers per workshop, for the listings table.
  const checkins = new Map<string, number>();
  if (all.length) {
    const { data: ci } = (await getAdminSupabase()?.from("bookings").select("workshop_id").not("checked_in_at", "is", null).in("workshop_id", all.map((w) => w.id))) ?? { data: null };
    for (const r of ci ?? []) checkins.set(r.workshop_id as string, (checkins.get(r.workshop_id as string) ?? 0) + 1);
  }
  const maxDay = Math.max(1, ...(o?.last_14_days ?? []).map((d) => d.bookings));
  const maxStudio = Math.max(1, ...(o?.studios ?? []).map((r) => r.revenue_inr));
  return (
    <>
      <section className="stage"><div className="wrap hero small"><h1>Platform <span>overview</span></h1></div></section>
      <main className="wrap">
        <div className="row" style={{ justifyContent: "flex-end", marginTop: 16 }}>
          <form action={signOutEverywhere}><button className="btn ghost" type="submit">Sign out of all devices</button></form>
          <form action="/auth/signout" method="post"><button className="btn ghost" type="submit">Sign out</button></form>
        </div>
        {!o ? <p className="err" style={{ marginTop: 20 }}>Add SUPABASE_SERVICE_ROLE_KEY to see platform numbers.</p> : (
          <>
            <div className="tiles">
              {([[o.totals.live_workshops, "live workshops"], [o.totals.bookings, "bookings"], [inr(o.totals.booked_value_inr), "booked value"], [inr(o.totals.platform_earnings_inr), `your earnings at ${o.fee_percent}%`], [inr(o.totals.convenience_fees_inr), "convenience fees (cover gateway charges)"], [o.totals.dancers, "dancers"], [o.totals.studios, "studios"]] as [string | number, string][]).map(([v, l]) => <div className="tile" key={l}><b>{v}</b><span>{l}</span></div>)}
            </div>
            {o.totals.test_bookings > 0 && (
              <p className="fine" style={{ marginTop: 10 }} id="test-bookings">
                <b>Test bookings on live: {o.totals.test_bookings}</b> ({inr(o.totals.test_bookings_value_inr)} to collect at studios). No money was taken online, so they&apos;re left out of bookings, booked value and earnings above.
                {testBookingsAllowed ? " Test bookings are on (ALLOW_TEST_BOOKINGS) until online payments go live." : ""}
              </p>
            )}
            <div className="agrid">
              <section className="panel"><div className="sechead"><h2>Bookings by platform</h2><span>{o.totals.bookings} total</span></div>
                {(["web", "android", "ios"] as const).map((k) => <div className="hrow" key={k}><span>{SRC[k]}</span><div className="hbar"><i style={{ width: `${pct(o.by_platform[k], o.totals.bookings)}%` }} /></div><b>{o.by_platform[k]} · {pct(o.by_platform[k], o.totals.bookings)}%</b></div>)}
                <p className="fine">User accounts: {o.totals.dancer_accounts} ({o.signups_by_platform.web} web, {o.signups_by_platform.android} Android, {o.signups_by_platform.ios} iOS).</p>
              </section>
              <section className="panel"><div className="sechead"><h2>Bookings, last 14 days</h2><span>{o.last_14_days.reduce((n, d) => n + d.bookings, 0)} bookings</span></div>
                <div className="cols14" role="img" aria-label="Daily bookings for the last 14 days">
                  {o.last_14_days.map((d, i) => <div className="c" key={d.day} title={`${fmtDay(d.day)}: ${d.bookings} bookings, ${inr(d.value_inr)}`}><i style={{ height: `${Math.max(4, (d.bookings / maxDay) * 100)}%` }} /><span>{i % 2 ? "" : Number(d.day.slice(8))}</span></div>)}
                </div>
              </section>
              <section className="panel"><div className="sechead"><h2>Top studios</h2><span>by revenue</span></div>
                {o.studios.map((r, i) => <div className="hrow" key={r.id}><span>{i + 1}. {r.name}</span><div className="hbar"><i style={{ width: `${pct(r.revenue_inr, maxStudio)}%`, background: gradient(r.name) }} /></div><b>{inr(r.revenue_inr)}</b></div>)}
              </section>
              <section className="panel"><div className="sechead"><h2>Top artists</h2><span>by bookings</span></div>
                {o.top_artists.length ? o.top_artists.map((a) => <div className="hrow" key={a.name}><span>{a.name}</span><b>{a.bookings} · {inr(a.revenue_inr)}</b></div>) : <p className="fine">No paid bookings yet.</p>}
              </section>
            </div>

            <div className="sechead" style={{ marginTop: 28 }}><h2>Studios</h2><span>each studio sees only its own data</span></div>
            <div className="tablewrap" style={{ marginTop: 0 }}>
              <table>
                <thead><tr><th>Studio</th><th>Live</th><th>Bookings</th><th>Revenue</th><th>Your {o.fee_percent}%</th><th>Avg fill</th><th>Interested</th><th>Payouts</th><th>Login</th></tr></thead>
                <tbody>{o.studios.map((r) => (
                  <tr key={r.id}><td><b>{r.name}</b></td><td>{r.live_workshops}</td><td>{r.bookings}</td><td>{inr(r.revenue_inr)}</td><td>{inr(r.platform_earnings_inr)}</td><td>{r.avg_fill_percent == null ? "–" : `${r.avg_fill_percent}%`}</td><td>{r.interested}</td>
                    <td>{r.payouts_linked ? <span className="pill live">Linked</span> : <span className="pill off">Not set</span>}</td><td>{r.has_login ? <span className="pill live">Set up</span> : <span className="pill off">None</span>}</td></tr>
                ))}</tbody>
              </table>
            </div>

            <div className="sechead" style={{ marginTop: 28 }}><h2>Latest bookings</h2></div>
            <div className="tablewrap" style={{ marginTop: 0 }}>
              <table>
                <thead><tr><th>Dancer</th><th>Workshop</th><th>Studio</th><th>Platform</th><th>Amount</th><th>When</th></tr></thead>
                <tbody>{o.recent_bookings.map((b) => (
                  <tr key={b.id}><td><b>{b.name}</b>{b.age ? <span className="sub">{b.age} yrs</span> : null}</td><td>{b.artist}<span className="sub">{b.workshop}</span></td><td>{b.studio}</td><td>{SRC[b.source] ?? "Website"}</td><td>{b.amount_inr === 0 && b.status !== "test" ? "Free" : inr(b.amount_inr)} {b.status === "test" && <span className={`pill ${payStatus(b, testBookingsAllowed).tone}`}>{payStatus(b, testBookingsAllowed).label}</span>}</td><td>{fmtDay(istDay(b.created_at))}</td></tr>
                ))}
                {o.recent_bookings.length === 0 && <tr><td colSpan={6} className="sub">No bookings yet.</td></tr>}</tbody>
              </table>
            </div>
          </>
        )}

        <div className="sechead" style={{ marginTop: 28 }} id="studios"><h2>Studio setup</h2><span>details, map pin, booking email, payouts and login</span></div>
        {sp.studio && <p className={["saved", "added"].includes(sp.studio) ? "ok" : "err"} role="status">{STUDIO_MSG[sp.studio] ?? STUDIO_MSG.failed}</p>}
        {sp.teacher && <p className={sp.teacher === "err" || sp.teacher === "name" ? "err" : "ok"} role="status">{{ saved: "Teacher saved.", removed: "Teacher removed.", moved: "Order updated.", name: "Add the teacher's name." }[sp.teacher] ?? "Couldn't save that teacher. Try again."}</p>}
        {sp.login && <p className="ok" role="status">Login ready. Username: <b>{sp.login}</b> · Password: <b>{sp.login}</b>. Ask the studio to change it under My studio → Account &amp; security.</p>}
        <div className="studioadmin">
          {studioRows.map((st) => (
            <details key={st.id} className="panel">
              <summary><b>{st.name}</b>
                <span className="row">
                  {st.lat != null ? <span className="pill live">Pin</span> : <span className="pill off">No pin</span>}
                  {st.payout_account_id ? <span className="pill live">Payouts</span> : <span className="pill off">No payouts</span>}
                  {st.login_email ? <span className="pill live">Login</span> : <span className="pill off">No login</span>}
                </span>
              </summary>
              <form action={saveStudio} className="grid" style={{ marginTop: 12 }}>
                <input type="hidden" name="id" value={st.id} />
                <label className="field w2">Name<input id={`name-${st.id}`} name="name" required defaultValue={st.name} /></label>
                <label className="field">Area<input id={`area-${st.id}`} name="area" defaultValue={st.area ?? ""} placeholder="Koramangala" /></label>
                <label className="field">Instagram<input id={`ig-${st.id}`} name="instagram" defaultValue={st.instagram ?? ""} placeholder="@studio" /></label>
                <label className="field w2">Address<input id={`addr-${st.id}`} name="address" defaultValue={st.address ?? ""} /></label>
                <label className="field w2">Map pin<input id={`loc-${st.id}`} name="location" defaultValue={st.lat != null ? `${st.lat}, ${st.lng}` : ""} placeholder="Google Maps link or 12.93, 77.62" /></label>
                <label className="field w2">Website<input id={`web-${st.id}`} name="website" type="url" defaultValue={st.website ?? ""} placeholder="https://" /></label>
                <label className="field w2">Email for new bookings<input id={`ne-${st.id}`} name="notify_email" type="email" defaultValue={st.notify_email ?? ""} /></label>
                <label className="field w4">Razorpay linked account ID (payouts)<input id={`pay-${st.id}`} name="payout_account_id" defaultValue={st.payout_account_id ?? ""} placeholder="acc_XXXXXXXXXXXXXX" /></label>
                <PolicyEditor idPrefix={`pol-${st.id}`} preset={st.refund_policy_preset} text={st.refund_policy} />
                <StudioProfileFields s={{ ...st, google_rating: st.google_rating == null ? null : Number(st.google_rating) }} idPrefix={`pf-${st.id}`} />
                <div className="row w4"><button className="btn" type="submit">Save studio</button><Link className="btn ghost" href={`/studios/${st.slug}`}>View page</Link></div>
              </form>
              <form action={studioLogin} className="row" style={{ marginTop: 14, borderTop: "1px solid var(--line)", paddingTop: 12 }}>
                <input type="hidden" name="id" value={st.id} />
                <label className="field" style={{ flex: "1 1 240px" }}>Login email (gets password-reset links)<input id={`le-${st.id}`} name="login_email" type="email" required defaultValue={st.login_email ?? ""} /></label>
                <button className="btn ghost" type="submit">{st.login_email ? "Reset password to studio name" : "Create login"}</button>
              </form>
              <div style={{ marginTop: 14, borderTop: "1px solid var(--line)", paddingTop: 12 }}>
                <h3 className="formhead" style={{ margin: "0 0 10px" }}>Teachers</h3>
                <TeachersEditor studioId={st.id} teachers={allTeachers.filter((t) => t.studio_id === st.id)} back="/admin" />
              </div>
              <div style={{ marginTop: 14, borderTop: "1px solid var(--line)", paddingTop: 12 }}>
                <h3 className="formhead" style={{ margin: "0 0 10px" }}>Photos</h3>
                <GalleryEditor studioId={st.id} photos={allPhotos.filter((p) => p.studio_id === st.id)} admin />
              </div>
            </details>
          ))}
          <details className="panel">
            <summary><b>+ Add a studio</b></summary>
            <form action={saveStudio} className="grid" style={{ marginTop: 12 }}>
              <label className="field w2">Name<input id="new-name" name="name" required /></label>
              <label className="field">Area<input id="new-area" name="area" placeholder="Koramangala" /></label>
              <label className="field">Instagram<input id="new-ig" name="instagram" placeholder="@studio" /></label>
              <label className="field w2">Address<input id="new-addr" name="address" /></label>
              <label className="field w2">Map pin<input id="new-loc" name="location" placeholder="Google Maps link or 12.93, 77.62" /></label>
              <label className="field w4">Login email (optional: creates the studio&apos;s login now; username and starting password are the studio name)<input id="new-login" name="login_email" type="email" /></label>
              <div className="row w4"><button className="btn" type="submit">Add studio</button></div>
            </form>
          </details>
        </div>

        <div className="sechead" style={{ marginTop: 28 }} id="dancers"><h2>User accounts</h2><span>{dancers ? `${dancers.length} newest` : "run migration 0010 to see emails"}</span></div>
        <div className="tablewrap" style={{ marginTop: 0 }}>
          <table>
            <thead><tr><th>Dancer</th><th>Email</th><th>Phone</th><th>Signed in with</th><th>Joined</th></tr></thead>
            <tbody>
              {(dancers ?? []).map((d) => (
                <tr key={d.id}>
                  <td><b>{d.full_name || "–"}</b>{d.signup_source && d.signup_source !== "web" ? <span className="sub">{SRC[d.signup_source]}</span> : null}</td>
                  <td>{d.email ? <a href={`mailto:${d.email}`}>{d.email}</a> : "–"}</td>
                  <td>{d.phone || "–"}</td>
                  <td>{VIA[d.auth_provider ?? ""] ?? d.auth_provider ?? "–"}</td>
                  <td>{d.created_at ? fmtDay(istDay(d.created_at)) : "–"}</td>
                </tr>
              ))}
              {dancers?.length === 0 && <tr><td colSpan={5} className="sub">No dancer accounts yet.</td></tr>}
              {!dancers && <tr><td colSpan={5} className="sub">Run supabase/migrations/0010_profile_email.sql in the Supabase SQL editor to record and show each dancer&apos;s email.</td></tr>}
            </tbody>
          </table>
        </div>

        <div className="sechead" style={{ marginTop: 28 }} id="coupons"><h2>Coupons</h2><span>every studio&apos;s codes · studios fund their own</span></div>
        {sp.coupon && <p className="ok" role="status">{sp.coupon === "added" ? "Code created." : sp.coupon === "paused" ? "Code paused." : "Code is live again."}</p>}
        {sp.coupon_err && <p className="err" role="alert">{sp.coupon_err}</p>}
        <div className="tablewrap" style={{ marginTop: 0 }}>
          <table>
            <thead><tr><th>Code</th><th>Studio</th><th>Offer</th><th>Used</th><th>Given</th><th></th></tr></thead>
            <tbody>
              {allCoupons.map((c) => {
                const u = couponUses.get(c.id) ?? { n: 0, inr: 0 };
                const st = couponStatus(c);
                return (
                  <tr key={c.id}>
                    <td><b className="mono-code" style={{ fontSize: 15 }}>{c.code}</b></td>
                    <td>{studioName.get(c.studio_id) ?? "–"}</td>
                    <td>{offerText(c)}</td>
                    <td>{u.n}{c.max_uses ? ` / ${c.max_uses}` : ""}</td>
                    <td>{inr(u.inr)}</td>
                    <td>
                      <form action={adminToggleCoupon} className="row">
                        <span className={st.live ? "pill live" : "pill off"}>{st.label}</span>
                        <input type="hidden" name="id" value={c.id} />
                        <input type="hidden" name="op" value={c.active ? "pause" : "resume"} />
                        <button className="btn ghost" type="submit">{c.active ? "Pause" : "Resume"}</button>
                      </form>
                    </td>
                  </tr>
                );
              })}
              {allCoupons.length === 0 && <tr><td colSpan={6} className="sub">No codes yet. Studios create them on their dashboard.</td></tr>}
            </tbody>
          </table>
        </div>
        <details className="panel" style={{ marginTop: 12 }} open={!!sp.coupon_err}>
          <summary><b>+ New code for a studio</b></summary>
          <form action={adminCreateCoupon} className="coupongrid" style={{ marginTop: 12 }}>
            <label className="field w2">Studio<select id="acp-studio" name="studio_id" required defaultValue=""><option value="" disabled>Pick a studio</option>{studioRows.map((st) => <option key={st.id} value={st.id}>{st.name}</option>)}</select></label>
            <label className="field">Code<input id="acp-code" name="code" required minLength={3} maxLength={20} placeholder="DANCE20" style={{ textTransform: "uppercase" }} /></label>
            <label className="field">Type<select id="acp-kind" name="kind" defaultValue="percent"><option value="percent">% off</option><option value="flat">₹ off</option></select></label>
            <label className="field">How much off<input id="acp-value" name="value" type="number" required min="1" /></label>
            <label className="field">Max discount ₹ (for % off)<input id="acp-cap" name="max_discount_inr" type="number" min="1" /></label>
            <label className="field">Minimum price ₹<input id="acp-min" name="min_order_inr" type="number" min="0" /></label>
            <label className="field">Uses per person<input id="acp-per" name="max_uses_per_email" type="number" min="1" defaultValue={1} /></label>
            <label className="field">Starts<input id="acp-from" name="valid_from" type="date" /></label>
            <label className="field">Ends<input id="acp-until" name="valid_until" type="date" /></label>
            <label className="field">Total uses<input id="acp-uses" name="max_uses" type="number" min="1" /></label>
            <p className="fine w4">Works on all of that studio&apos;s workshops, and the studio funds the discount. Studios can pick specific workshops from their own dashboard.</p>
            <div className="row w4"><button className="btn" type="submit">Create code</button></div>
          </form>
        </details>

        <div className="sechead" style={{ marginTop: 28 }} id="listings"><h2>All listings</h2><span>edit, hide or show any workshop · <Link href="/submit">+ New workshop</Link></span></div>
        {sp.listing === "failed" && <p className="err" role="alert">Couldn&apos;t change that listing. Please try again.</p>}
        {sp.listing === "added" && <p className="ok" role="status">Workshop published. It&apos;s live on the site.</p>}
        {sp.listing === "saved" && <p className="ok" role="status">Workshop updated.</p>}
        <div className="tablewrap">
          <table>
            <thead><tr><th>Date</th><th>Workshop</th><th>Studio</th><th>Filled</th><th>Checked in</th><th>Interested</th><th></th></tr></thead>
            <tbody>
              {all.map((w) => (
                <tr key={w.id}>
                  <td>{fmtDay(istDay(w.starts_at))}</td>
                  <td><span className="swatch" style={{ background: gradient(w.choreographer_name) }} /><b>{w.choreographer_name}</b><span className="sub">{workshopLine(w)}</span></td>
                  <td>{w.studio.name}</td>
                  <td>{w.capacity ? `${w.seats_filled}/${w.capacity}` : "–"}</td>
                  <td>{checkins.get(w.id) ?? 0}</td>
                  <td>♥ {w.interested}</td>
                  <td>
                    <form action={setStatus} className="row">
                      <input type="hidden" name="id" value={w.id} />
                      <StatusPill w={w} />
                      {/* The new status rides in a hidden field: a submit button's own name/value is not sent by this form. */}
                      <input type="hidden" name="status" value={w.status === "approved" ? "rejected" : "approved"} />
                      {w.status === "approved"
                        ? <button className="btn ghost" type="submit">Hide</button>
                        : <button className="btn" type="submit">Show</button>}
                      <Link className="btn ghost" href={`/submit?id=${w.id}`}>Edit</Link>
                    </form>
                  </td>
                </tr>
              ))}
              {all.length === 0 && <tr><td colSpan={7} className="sub">No listings yet.</td></tr>}
            </tbody>
          </table>
        </div>
      </main>
    </>
  );
}
