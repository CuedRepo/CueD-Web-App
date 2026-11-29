import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { getSupabase, getViewer } from "@/lib/supabase";
import { getAllWorkshopsForAdmin } from "@/lib/data";
import { fmtDay, istDay } from "@/lib/format";
import { gradient } from "@/lib/styles";
import { getDancerAccounts, getOverview } from "@/lib/admin-stats";

const inr = (n: number) => `₹${n.toLocaleString("en-IN")}`;
const pct = (a: number, b: number) => (b ? Math.round((a / b) * 100) : 0);
const SRC: Record<string, string> = { web: "Website", android: "Android app", ios: "iOS app" };
const VIA: Record<string, string> = { google: "Google", apple: "Apple", email: "Email code", phone: "Phone code" };

export const dynamic = "force-dynamic";
export const metadata = { title: "Admin · cueD" };

async function setStatus(formData: FormData) {
  "use server";
  const { profile } = await getViewer();
  const supabase = await getSupabase();
  if (!supabase || profile?.role !== "admin") redirect("/");
  const status = formData.get("status") === "approved" ? "approved" : "rejected";
  await supabase.from("workshops").update({ status }).eq("id", String(formData.get("id")));
  revalidatePath("/admin");
  revalidatePath("/");
}

export default async function AdminPage() {
  const { profile } = await getViewer();
  if (profile?.role !== "admin") redirect("/login?as=admin");
  const [all, o, dancers] = await Promise.all([getAllWorkshopsForAdmin(), getOverview(), getDancerAccounts()]);
  const maxDay = Math.max(1, ...(o?.last_14_days ?? []).map((d) => d.bookings));
  const maxStudio = Math.max(1, ...(o?.studios ?? []).map((r) => r.revenue_inr));
  return (
    <>
      <section className="stage"><div className="wrap hero small"><h1>Platform <span>overview</span></h1></div></section>
      <main className="wrap">
        {!o ? <p className="err" style={{ marginTop: 20 }}>Add SUPABASE_SERVICE_ROLE_KEY to see platform numbers.</p> : (
          <>
            <div className="tiles">
              {([[o.totals.live_workshops, "live workshops"], [o.totals.bookings, "bookings"], [inr(o.totals.booked_value_inr), "booked value"], [inr(o.totals.platform_earnings_inr), `your earnings at ${o.fee_percent}%`], [inr(o.totals.convenience_fees_inr), "convenience fees (cover gateway charges)"], [o.totals.dancers, "dancers"], [o.totals.studios, "studios"]] as [string | number, string][]).map(([v, l]) => <div className="tile" key={l}><b>{v}</b><span>{l}</span></div>)}
            </div>
            <div className="agrid">
              <section className="panel"><div className="sechead"><h2>Bookings by platform</h2><span>{o.totals.bookings} total</span></div>
                {(["web", "android", "ios"] as const).map((k) => <div className="hrow" key={k}><span>{SRC[k]}</span><div className="hbar"><i style={{ width: `${pct(o.by_platform[k], o.totals.bookings)}%` }} /></div><b>{o.by_platform[k]} · {pct(o.by_platform[k], o.totals.bookings)}%</b></div>)}
                <p className="fine">Dancer accounts: {o.totals.dancer_accounts} ({o.signups_by_platform.web} web, {o.signups_by_platform.android} Android, {o.signups_by_platform.ios} iOS).</p>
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
                  <tr key={b.id}><td><b>{b.name}</b>{b.age ? <span className="sub">{b.age} yrs</span> : null}</td><td>{b.artist}<span className="sub">{b.workshop}</span></td><td>{b.studio}</td><td>{SRC[b.source] ?? "Website"}</td><td>{inr(b.amount_inr)}</td><td>{fmtDay(istDay(b.created_at))}</td></tr>
                ))}
                {o.recent_bookings.length === 0 && <tr><td colSpan={6} className="sub">No paid bookings yet.</td></tr>}</tbody>
              </table>
            </div>
          </>
        )}

        <div className="sechead" style={{ marginTop: 28 }} id="dancers"><h2>Dancer accounts</h2><span>{dancers ? `${dancers.length} newest` : "run migration 0010 to see emails"}</span></div>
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

        <div className="sechead" style={{ marginTop: 28 }}><h2>All listings</h2><span>hide or show any workshop</span></div>
        <div className="tablewrap">
          <table>
            <thead><tr><th>Date</th><th>Workshop</th><th>Studio</th><th>Filled</th><th>Interested</th><th></th></tr></thead>
            <tbody>
              {all.map((w) => (
                <tr key={w.id}>
                  <td>{fmtDay(istDay(w.starts_at))}</td>
                  <td><span className="swatch" style={{ background: gradient(w.choreographer_name) }} /><b>{w.choreographer_name}</b><span className="sub">{w.title}{w.song ? ` · ♪ ${w.song}` : ""}</span></td>
                  <td>{w.studio.name}</td>
                  <td>{w.capacity ? `${w.seats_filled}/${w.capacity}` : "–"}</td>
                  <td>♥ {w.interested}</td>
                  <td>
                    <form action={setStatus} className="row">
                      <input type="hidden" name="id" value={w.id} />
                      {w.status === "approved" ? <span className="pill live">Live</span> : <span className="pill off">Hidden</span>}
                      {w.status === "approved"
                        ? <button className="btn ghost" name="status" value="rejected" type="submit">Hide</button>
                        : <button className="btn" name="status" value="approved" type="submit">Show</button>}
                    </form>
                  </td>
                </tr>
              ))}
              {all.length === 0 && <tr><td colSpan={6} className="sub">No listings yet.</td></tr>}
            </tbody>
          </table>
        </div>
      </main>
    </>
  );
}
