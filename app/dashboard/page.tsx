import Link from "next/link";
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { getSupabase, getViewer } from "@/lib/supabase";
import { getStudioBookings, getStudioWorkshops, getStudios } from "@/lib/data";
import { fmtDay, fmtRange, istDay } from "@/lib/format";
import { gradient, initials } from "@/lib/styles";
import { PendingButton } from "@/components/PendingButton";
import { getAttendees, matchesSearch, type Attendee } from "@/lib/attendees";
import { checkInMessage, istTime, normalizeCode, type CheckInResult } from "@/lib/tickets";
import type { SupabaseClient } from "@supabase/supabase-js";

export const dynamic = "force-dynamic";
export const metadata = { title: "Dashboard · cueD" };

async function updateSpots(formData: FormData) {
  "use server";
  const supabase = await getSupabase();
  const { profile } = await getViewer();
  if (!supabase || profile?.role !== "studio" || !profile.studio_id) redirect("/login?as=studio");
  const filled = Math.max(0, Number(formData.get("seats_filled")) || 0);
  const capRaw = String(formData.get("capacity") ?? "").trim();
  const { error } = await supabase
    .from("workshops")
    .update({ seats_filled: filled, capacity: capRaw === "" ? null : Math.max(1, Number(capRaw) || 1) })
    .eq("id", String(formData.get("id")))
    .eq("studio_id", profile.studio_id);
  revalidatePath("/");
  redirect(error ? "/dashboard?err=spots#workshops" : "/dashboard?spots=1#workshops");
}

/** Hides a workshop from dancers, or shows it again. */
async function setVisibility(formData: FormData) {
  "use server";
  const supabase = await getSupabase();
  const { profile } = await getViewer();
  if (!supabase || profile?.role !== "studio" || !profile.studio_id) redirect("/login?as=studio");
  const status = formData.get("status") === "approved" ? "approved" : "rejected";
  const { error } = await supabase.from("workshops").update({ status }).eq("id", String(formData.get("id"))).eq("studio_id", profile.studio_id);
  revalidatePath("/");
  redirect(error ? "/dashboard?err=spots#workshops" : `/dashboard?${status === "approved" ? "shown" : "hidden"}=1#workshops`);
}

/** Checks a dancer in (or undoes it) from the dashboard list. The RPC checks the ticket belongs to this studio. */
async function dashCheckIn(formData: FormData) {
  "use server";
  const supabase = await getSupabase();
  const { profile } = await getViewer();
  if (!supabase || profile?.role !== "studio") redirect("/login?as=studio");
  const undo = formData.get("undo") === "1";
  const { data } = await supabase.rpc("check_in_ticket", { p_code: normalizeCode(formData.get("code")), p_undo: undo }).maybeSingle();
  const r = (data ?? { status: "not_found", name: null }) as CheckInResult;
  const q = new URLSearchParams({ w: String(formData.get("w") ?? ""), ci: r.status, who: r.name ?? "" });
  if (undo) q.set("undo", "1");
  if (formData.get("q")) q.set("q", String(formData.get("q")));
  revalidatePath("/dashboard");
  redirect(`/dashboard?${q}#checkin`);
}

/** Today's workshop (Bengaluru date), else the next upcoming one, else the most recent. */
function defaultCheckInWorkshop(list: { id: string; starts_at: string; status?: string }[]) {
  const today = istDay(new Date());
  const live = list.filter((w) => w.status === "approved");
  return (
    live.find((w) => istDay(w.starts_at) === today) ??
    live.find((w) => Date.parse(w.starts_at) > Date.now()) ??
    [...list].reverse().find((w) => Date.parse(w.starts_at) <= Date.now()) ??
    list[0]
  )?.id;
}

/** A studio's home after sign-in: numbers, registrations and its workshops. Profile and security live on /studio. */
export default async function Dashboard({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const sp = await searchParams;
  const { user, profile } = await getViewer();
  if (!user) redirect("/login?as=studio");
  if (profile?.role === "admin") redirect("/admin");
  if (profile?.role !== "studio" || !profile.studio_id) redirect("/");
  const [studio, workshops, bookings, details] = await Promise.all([
    getStudios().then((all) => all.find((s) => s.id === profile.studio_id)),
    getStudioWorkshops(profile.studio_id),
    getStudioBookings(profile.studio_id),
    getSupabase().then((sb) => sb!.rpc("my_studio_private").maybeSingle()),
  ]);
  const extra = (details.data ?? {}) as { payout_account_id?: string | null };
  // Check-in: the chosen workshop's confirmed dancers, searchable by name, phone or ticket code.
  const ciId = workshops.some((w) => w.id === sp.w) ? sp.w! : defaultCheckInWorkshop(workshops);
  const ciWorkshop = workshops.find((w) => w.id === ciId);
  const sb = (await getSupabase()) as unknown as SupabaseClient;
  const attendees: Attendee[] = ciId ? await getAttendees(sb, ciId) : [];
  const checkedIn = attendees.filter((a) => a.checked_in_at).length;
  const q = sp.q ?? "";
  const shownAttendees = attendees.filter((a) => matchesSearch(a, q));
  const ciMsg = sp.ci ? checkInMessage({ status: sp.ci as CheckInResult["status"], name: sp.who ?? null, checked_in_at: attendees.find((a) => a.name === sp.who)?.checked_in_at ?? null }, sp.undo === "1") : null;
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
      <section className="stage"><div className="wrap hero small"><h1>Your <span>dashboard</span></h1></div></section>
      <main className="wrap">
        <div className="dashhead">
          <h1><span className="mono" style={{ background: gradient(name) }}>{initials(name)}</span>{name}</h1>
          <Link className="btn" href="/submit">+ New workshop</Link>
        </div>
        <div className="tiles">{tiles.map(([v, l]) => <div className="tile" key={l}><b>{v}</b><span>{l}</span></div>)}</div>
        {sp.added && <p className="ok">Published · it&apos;s live on Workshops</p>}

        <div className="sechead" style={{ marginTop: 28 }} id="checkin"><h2>Check-in</h2>
          {ciWorkshop && <span className="ci-count" aria-live="polite">{checkedIn} / {attendees.length} checked in</span>}</div>
        {workshops.length === 0 ? (
          <p className="fine">Publish a workshop and its bookings show up here on the day.</p>
        ) : (
          <div className="panel" style={{ display: "grid", gap: 12 }}>
            <form method="get" action="/dashboard#checkin" className="checkin-search">
              <label className="field">Workshop
                <select id="ci-w" name="w" defaultValue={ciId}>
                  {workshops.map((w) => <option key={w.id} value={w.id}>{fmtDay(istDay(w.starts_at))} · {istTime(w.starts_at)} · {w.choreographer_name}</option>)}
                </select>
              </label>
              <label className="field">Search<input id="ci-q" name="q" type="search" defaultValue={q} placeholder="Name, phone or ticket code" /></label>
              <button className="btn ghost" type="submit">Show</button>
              {ciId && <a className="btn ghost" href={`/api/v1/studio/workshops/${ciId}/attendees?format=csv`} download>Download list (CSV)</a>}
            </form>
            {ciMsg && <p className={sp.ci === "ok" ? "ok" : "err"} role="status">{ciMsg}</p>}
            <p className="fine">Scan a dancer&apos;s QR with your phone camera. It opens their ticket, where you can tap Check in.</p>
            <div className="tablewrap" style={{ marginTop: 0 }}>
              <table>
                <thead><tr><th>Dancer</th><th>Ticket</th><th>Status</th><th></th></tr></thead>
                <tbody>
                  {shownAttendees.map((a) => (
                    <tr key={a.id}>
                      <td><b>{a.name}</b><span className="sub"><a href={`tel:${a.phone}`}>{a.phone}</a>{a.age ? ` · Age ${a.age}` : ""}</span></td>
                      <td><span className="mono-code" style={{ fontSize: 14 }}>{a.ticket_code}</span>{a.status === "test" && <span className="sub">Test booking</span>}</td>
                      <td>{a.checked_in_at ? <span className="pill live">In · {istTime(a.checked_in_at)}</span> : <span className="pill off">Not yet</span>}</td>
                      <td>
                        <form action={dashCheckIn}>
                          <input type="hidden" name="code" value={a.ticket_code} />
                          <input type="hidden" name="w" value={ciId} />
                          <input type="hidden" name="q" value={q} />
                          {a.checked_in_at
                            ? <><input type="hidden" name="undo" value="1" /><PendingButton className="btn ghost">Undo</PendingButton></>
                            : <PendingButton pendingText="Checking in…">Check in</PendingButton>}
                        </form>
                      </td>
                    </tr>
                  ))}
                  {shownAttendees.length === 0 && <tr><td colSpan={4} className="sub">{attendees.length === 0 ? "No confirmed bookings for this workshop yet." : "No one matches that search."}</td></tr>}
                </tbody>
              </table>
            </div>
          </div>
        )}
        {sp.edited && <p className="ok">Workshop updated</p>}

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
              {workshops.length === 0 && <tr><td colSpan={5} className="sub">No workshops yet. <Link href="/submit">Publish your first one</Link>.</td></tr>}
            </tbody>
          </table>
        </div>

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
      </main>
    </>
  );
}
