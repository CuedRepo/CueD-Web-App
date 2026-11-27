import Link from "next/link";
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { getSupabase, getViewer } from "@/lib/supabase";
import { getStudioBookings, getStudioWorkshops, getStudios } from "@/lib/data";
import { fmtDay, fmtRange, istDay } from "@/lib/format";
import { gradient, initials } from "@/lib/styles";

export const dynamic = "force-dynamic";
export const metadata = { title: "Studio dashboard · Dancers WKND" };

async function updateSpots(formData: FormData) {
  "use server";
  const supabase = await getSupabase();
  const { profile } = await getViewer();
  if (!supabase || profile?.role !== "studio" || !profile.studio_id) redirect("/login?next=/studio");
  const filled = Math.max(0, Number(formData.get("seats_filled")) || 0);
  const capRaw = String(formData.get("capacity") ?? "").trim();
  await supabase
    .from("workshops")
    .update({ seats_filled: filled, capacity: capRaw === "" ? null : Math.max(1, Number(capRaw)) })
    .eq("id", String(formData.get("id")))
    .eq("studio_id", profile.studio_id);
  revalidatePath("/studio");
  revalidatePath("/");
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

export default async function StudioDashboard({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const sp = await searchParams;
  const { user, profile } = await getViewer();
  if (!user) redirect("/login?next=/studio");
  if (profile?.role === "admin") redirect("/admin");
  if (profile?.role !== "studio" || !profile.studio_id) {
    return (
      <>
        <section className="stage"><div className="wrap hero small"><h1>For <span>studios</span></h1></div></section>
        <main className="wrap"><div className="panel narrow"><h1>Studio tools</h1><p>Only studio accounts can add workshops. If you run a studio, ask the Dancers WKND team to link your account.</p><Link className="btn ghost" href="/me">Go to my profile</Link></div></main>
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

        <div className="sechead" style={{ marginTop: 28 }}><h2>Workshops</h2></div>
        <div className="tablewrap" style={{ marginTop: 0 }}>
          <table>
            <thead><tr><th>When</th><th>Workshop</th><th>Interested</th><th>Filled / capacity</th><th></th></tr></thead>
            <tbody>
              {workshops.map((w) => (
                <tr key={w.id}>
                  <td>{fmtDay(istDay(w.starts_at))}<span className="sub">{fmtRange(w.starts_at, w.duration_minutes)}</span></td>
                  <td><span className="swatch" style={{ background: gradient(w.style) }} /><b>{w.choreographer_name}</b><span className="sub">{w.title}{w.song ? ` · ♪ ${w.song}` : ""}</span></td>
                  <td>♥ {w.interested} {w.trending && <span className="pill trend">Trending</span>}</td>
                  <td>
                    <form action={updateSpots} className="seat">
                      <input type="hidden" name="id" value={w.id} />
                      <input id={`filled-${w.id}`} name="seats_filled" type="number" min="0" defaultValue={w.seats_filled} aria-label="Spots filled" />/
                      <input id={`cap-${w.id}`} name="capacity" type="number" min="1" defaultValue={w.capacity ?? ""} aria-label="Capacity" />
                      <button type="submit">Save</button>
                    </form>
                  </td>
                  <td>{w.status === "approved" ? <span className="pill live">Live</span> : <span className="pill off">Hidden</span>}</td>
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
      </main>
    </>
  );
}
