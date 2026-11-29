import Link from "next/link";
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { getSupabase, getViewer } from "@/lib/supabase";
import { getStudioBookings, getStudioWorkshops, getStudios } from "@/lib/data";
import { fmtDay, fmtRange, istDay } from "@/lib/format";
import { gradient, initials } from "@/lib/styles";
import { anonClient, studioAuthPassword } from "@/lib/auth";

export const dynamic = "force-dynamic";
export const metadata = { title: "Studio dashboard · cueD" };

async function updateSpots(formData: FormData) {
  "use server";
  const supabase = await getSupabase();
  const { profile } = await getViewer();
  if (!supabase || profile?.role !== "studio" || !profile.studio_id) redirect("/login?next=/studio");
  const filled = Math.max(0, Number(formData.get("seats_filled")) || 0);
  const capRaw = String(formData.get("capacity") ?? "").trim();
  const { error } = await supabase
    .from("workshops")
    .update({ seats_filled: filled, capacity: capRaw === "" ? null : Math.max(1, Number(capRaw) || 1) })
    .eq("id", String(formData.get("id")))
    .eq("studio_id", profile.studio_id);
  revalidatePath("/");
  redirect(error ? "/studio?err=spots#workshops" : "/studio?spots=1#workshops");
}

/** Hides a workshop from dancers, or shows it again. */
async function setVisibility(formData: FormData) {
  "use server";
  const supabase = await getSupabase();
  const { profile } = await getViewer();
  if (!supabase || profile?.role !== "studio" || !profile.studio_id) redirect("/login?next=/studio");
  const status = formData.get("status") === "approved" ? "approved" : "rejected";
  const { error } = await supabase.from("workshops").update({ status }).eq("id", String(formData.get("id"))).eq("studio_id", profile.studio_id);
  revalidatePath("/");
  redirect(error ? "/studio?err=spots#workshops" : `/studio?${status === "approved" ? "shown" : "hidden"}=1#workshops`);
}

async function updateProfile(formData: FormData) {
  "use server";
  const supabase = await getSupabase();
  const { profile } = await getViewer();
  if (!supabase || profile?.role !== "studio" || !profile.studio_id) redirect("/login?next=/studio");
  const s = (k: string) => String(formData.get(k) ?? "").trim();
  // Accept "12.93, 77.62" or a Google Maps link containing @lat,lng or ?q=lat,lng.
  const m = s("location").match(/(-?\d{1,2}\.\d+)\s*,\s*(-?\d{1,3}\.\d+)/);
  await supabase.rpc("update_my_studio", {
    p_area: s("area") || null,
    p_address: s("address") || null,
    p_lat: m ? Number(m[1]) : null,
    p_lng: m ? Number(m[2]) : null,
    p_notify_email: s("notify_email") || null,
    p_instagram: s("instagram").replace(/^@/, "") || null,
  });
  revalidatePath("/studio");
  revalidatePath("/studios");
  redirect("/studio?saved=1");
}

async function changePassword(formData: FormData) {
  "use server";
  const supabase = await getSupabase();
  const { user, profile } = await getViewer();
  if (!supabase || !user?.email || profile?.role !== "studio") redirect("/login?as=studio");
  const cur = String(formData.get("current") ?? ""), a = String(formData.get("password") ?? ""), b = String(formData.get("confirm") ?? "");
  if (a.length < 8) redirect("/studio?pw=short#account");
  if (a !== b) redirect("/studio?pw=match#account");
  // Check the current password on a throwaway client so the studio's own session isn't replaced.
  const check = await anonClient().auth.signInWithPassword({ email: user.email, password: studioAuthPassword(cur) });
  if (check.error) redirect("/studio?pw=current#account");
  const { error } = await supabase.auth.updateUser({ password: studioAuthPassword(a) });
  redirect(error ? "/studio?pw=failed#account" : "/studio?password=1#account");
}

async function signOutEverywhere() {
  "use server";
  const supabase = await getSupabase();
  await supabase?.auth.signOut({ scope: "global" });
  redirect("/login?as=studio");
}

const PW_ERR: Record<string, string> = { short: "Use at least 8 characters for the new password.", match: "The two new passwords don't match.", current: "Your current password isn't right.", failed: "Couldn't update the password. Try again." };

export default async function StudioDashboard({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const sp = await searchParams;
  const { user, profile } = await getViewer();
  if (!user) redirect("/login?as=studio");
  if (profile?.role === "admin") redirect("/admin");
  if (profile?.role !== "studio" || !profile.studio_id) {
    return (
      <>
        <section className="stage"><div className="wrap hero small"><h1>For <span>studios</span></h1></div></section>
        <main className="wrap"><div className="panel narrow"><h1>Studio tools</h1><p>This account isn&apos;t a studio login. Studios sign in with their studio name under Sign in → Studio.</p><Link className="btn ghost" href="/me">Go to my profile</Link></div></main>
      </>
    );
  }
  const [studio, workshops, bookings, details] = await Promise.all([
    getStudios().then((all) => all.find((s) => s.id === profile.studio_id)),
    getStudioWorkshops(profile.studio_id),
    getStudioBookings(profile.studio_id),
    getSupabase().then((sb) => sb!.rpc("my_studio_private").maybeSingle()),
  ]);
  const extra = (details.data ?? {}) as { notify_email?: string | null; payout_account_id?: string | null };
  const revenue = bookings.filter((b) => b.status === "paid").reduce((n, b) => n + b.amount_inr, 0);
  const name = studio?.name ?? "Your studio";
  const live = workshops.filter((w) => w.status === "approved");
  const filled = live.reduce((n, w) => n + w.seats_filled, 0);
  const capacity = live.reduce((n, w) => n + (w.capacity ?? 0), 0);
  const tiles: [string | number, string][] = [
    [live.length, "upcoming"],
    [bookings.length, "registrations"],
    [`₹${revenue.toLocaleString("en-IN")}`, "paid to you"],
    [live.reduce((n, w) => n + w.interested, 0), "interested"],
    [filled, "spots filled"],
    [capacity ? `${Math.round((filled / capacity) * 100)}%` : "–", "avg fill"],
  ];
  return (
    <>
      <section className="stage"><div className="wrap hero small"><h1>For <span>studios</span></h1></div></section>
      <main className="wrap">
        <div className="dashhead">
          <h1><span className="mono" style={{ background: gradient(name) }}>{initials(name)}</span>{name}</h1>
          <Link className="btn" href="/submit">+ New workshop</Link>
        </div>
        <div className="tiles">{tiles.map(([v, l]) => <div className="tile" key={l}><b>{v}</b><span>{l}</span></div>)}</div>
        {sp.added && <p className="ok">Published · it&apos;s live on Workshops</p>}
        {sp.saved && <p className="ok">Studio details saved</p>}
        {sp.password && <p className="ok">Password updated</p>}
        {sp.edited && <p className="ok">Workshop updated</p>}

        <div className="sechead" style={{ marginTop: 28 }}><h2>Registrations</h2><span>{extra.payout_account_id ? "payments on" : "test mode · payments not set up yet"}</span></div>
        <div className="tablewrap" style={{ marginTop: 0 }}>
          <table>
            <thead><tr><th>Booked</th><th>Dancer</th><th>Contact</th><th>Workshop</th><th>Paid</th></tr></thead>
            <tbody>
              {bookings.map((b) => (
                <tr key={b.id}>
                  <td>{fmtDay(istDay(b.created_at))}</td>
                  <td><b>{b.name}</b>{b.age ? <span className="sub">Age {b.age}</span> : null}</td>
                  <td><a href={`tel:${b.phone}`}>{b.phone}</a><span className="sub"><a href={`mailto:${b.email}`}>{b.email}</a></span></td>
                  <td>{b.workshop.choreographer_name}<span className="sub">{fmtDay(istDay(b.workshop.starts_at))} · {b.workshop.title}</span></td>
                  <td>₹{b.amount_inr.toLocaleString("en-IN")} {b.status === "test" ? <span className="pill off">Test</span> : <span className="pill live">Paid</span>}</td>
                </tr>
              ))}
              {bookings.length === 0 && <tr><td colSpan={5} className="sub">No registrations yet. They appear here the moment a dancer pays.</td></tr>}
            </tbody>
          </table>
        </div>

        <div className="sechead" style={{ marginTop: 28 }} id="workshops"><h2>Workshops</h2>
          {sp.spots && <span className="ok">Spots saved</span>}{sp.hidden && <span className="ok">Hidden from dancers</span>}{sp.shown && <span className="ok">Live again</span>}
          {sp.err && <span className="err" role="alert">Couldn&apos;t save that. Try again.</span>}</div>
        <div className="tablewrap" style={{ marginTop: 0 }}>
          <table>
            <thead><tr><th>When</th><th>Workshop</th><th>Interested</th><th>Filled / capacity</th><th></th></tr></thead>
            <tbody>
              {workshops.map((w) => (
                <tr key={w.id}>
                  <td>{fmtDay(istDay(w.starts_at))}<span className="sub">{fmtRange(w.starts_at, w.duration_minutes)}</span></td>
                  <td><span className="swatch" style={{ background: gradient(w.choreographer_name) }} /><b>{w.choreographer_name}</b><span className="sub">{w.title}{w.song ? ` · ♪ ${w.song}` : ""}</span></td>
                  <td>♥ {w.interested} {w.trending && <span className="pill trend">Trending</span>}</td>
                  <td>
                    <form action={updateSpots} className="seat">
                      <input type="hidden" name="id" value={w.id} />
                      <input id={`filled-${w.id}`} name="seats_filled" type="number" min="0" defaultValue={w.seats_filled} aria-label="Spots filled" />/
                      <input id={`cap-${w.id}`} name="capacity" type="number" min="1" defaultValue={w.capacity ?? ""} aria-label="Capacity" />
                      <button type="submit">Save</button>
                    </form>
                  </td>
                  <td>
                    <div className="row">
                      {w.status === "approved" ? <span className="pill live">Live</span> : <span className="pill off">Hidden</span>}
                      <Link className="btn ghost" href={`/submit?id=${w.id}`}>Edit</Link>
                      <form action={setVisibility}>
                        <input type="hidden" name="id" value={w.id} />
                        {/* The new status rides in a hidden field: a submit button's own name/value is not sent by this form. */}
                        <input type="hidden" name="status" value={w.status === "approved" ? "rejected" : "approved"} />
                        {w.status === "approved"
                          ? <button className="btn ghost" type="submit">Hide</button>
                          : <button className="btn ghost" type="submit">Show</button>}
                      </form>
                    </div>
                  </td>
                </tr>
              ))}
              {workshops.length === 0 && <tr><td colSpan={5} className="sub">No workshops yet.</td></tr>}
            </tbody>
          </table>
        </div>

        <div className="sechead" style={{ marginTop: 28 }}><h2>Studio details</h2></div>
        <form action={updateProfile} className="panel grid">
          <label className="field">Area<input id="area" name="area" defaultValue={studio?.area ?? ""} placeholder="Koramangala" /></label>
          <label className="field w2">Address<input id="address" name="address" defaultValue={studio?.address ?? ""} placeholder="Street, area, Bengaluru" /></label>
          <label className="field">Instagram<input id="instagram" name="instagram" defaultValue={studio?.instagram ?? ""} placeholder="@yourstudio" /></label>
          <label className="field w2">Map pin<input id="location" name="location" defaultValue={studio?.lat != null ? `${studio.lat}, ${studio.lng}` : ""} placeholder="Paste a Google Maps link or 12.93, 77.62" /></label>
          <label className="field w2">Email for new bookings<input id="notify_email" name="notify_email" type="email" defaultValue={extra.notify_email ?? ""} /></label>
          <div className="row w4"><button className="btn" type="submit">Save details</button></div>
        </form>

        <div className="sechead" style={{ marginTop: 28 }} id="account"><h2>Account &amp; security</h2><span>signed in as {name}</span></div>
        <div className="mapwrap" style={{ marginTop: 0 }}>
          <form action={changePassword} className="panel sheet-form">
            <h2 className="formhead">Change password</h2>
            {sp.pw && <p className="err" role="alert">{PW_ERR[sp.pw] ?? PW_ERR.failed}</p>}
            <label className="field">Current password<input name="current" type="password" autoComplete="current-password" required /></label>
            <label className="field">New password<input name="password" type="password" autoComplete="new-password" minLength={8} required /></label>
            <label className="field">Confirm new password<input name="confirm" type="password" autoComplete="new-password" minLength={8} required /></label>
            <div><button className="btn" type="submit">Update password</button></div>
          </form>
          <div className="panel sheet-form">
            <h2 className="formhead">Login</h2>
            <p className="fine">Username: <b>{name}</b>. Only this studio&apos;s data is visible to this login. Forgot the password? Use &quot;Forgot password&quot; on the sign-in page and a reset link goes to {user.email}.</p>
            <form action={signOutEverywhere}><button className="btn ghost" type="submit">Sign out of all devices</button></form>
            <form action="/auth/signout" method="post"><button className="btn ghost" type="submit">Sign out</button></form>
          </div>
        </div>
      </main>
    </>
  );
}
