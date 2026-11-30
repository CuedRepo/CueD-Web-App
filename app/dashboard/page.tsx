import Link from "next/link";
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { getSupabase, getViewer } from "@/lib/supabase";
import { getStudioBookings, getStudioWorkshops, getStudios } from "@/lib/data";
import { fmtDay, fmtRange, istDay, workshopLine } from "@/lib/format";
import { gradient, initials } from "@/lib/styles";
import { PendingButton } from "@/components/PendingButton";
import { parseCouponForm } from "@/lib/coupon-input";
import { couponStatus, offerText } from "@/lib/coupons";
import { getAttendees, matchesSearch, type Attendee } from "@/lib/attendees";
import { CHECK_IN_OPENS_HOURS, checkInMessage, checkInOpen, checkInOpensAt, istTime, istWhen, normalizeCode, type CheckInResult } from "@/lib/tickets";
import type { SupabaseClient } from "@supabase/supabase-js";
import { avgFillPercent, revenueWindowStart, upcomingFill, weeklyRevenue } from "@/lib/analytics";
import { RevenueChart } from "@/components/RevenueChart";
import { FillChart } from "@/components/FillChart";
import { testBookingsAllowed } from "@/lib/bookings";
import { payStatus } from "@/lib/pay-status";

export const dynamic = "force-dynamic";
export const metadata = { title: "Dashboard · cueD" };

async function updateSpots(formData: FormData) {
  "use server";
  const supabase = await getSupabase();
  const { profile } = await getViewer();
  if (!supabase || profile?.role !== "studio" || !profile.studio_id) redirect("/login?as=studio");
  const filled = Math.max(0, Math.floor(Number(formData.get("seats_filled")) || 0));
  const capRaw = String(formData.get("capacity") ?? "").trim();
  const capacity = capRaw === "" ? null : Math.max(1, Math.floor(Number(capRaw)) || 1);
  // Same rule as the New/Edit form: never more spots filled than there are spots.
  if (capacity != null && filled > capacity) redirect("/dashboard?err=overfill#workshops");
  const { data, error } = await supabase
    .from("workshops")
    .update({ seats_filled: filled, capacity })
    .eq("id", String(formData.get("id")))
    .eq("studio_id", profile.studio_id)
    .select("id");
  revalidatePath("/");
  redirect(error || !data?.length ? "/dashboard?err=spots#workshops" : "/dashboard?spots=1#workshops");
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

/** Creates a coupon for this studio (the studio comes from the login, never from the form). */
async function createCoupon(formData: FormData) {
  "use server";
  const supabase = await getSupabase();
  const { user, profile } = await getViewer();
  if (!supabase || profile?.role !== "studio" || !profile.studio_id) redirect("/login?as=studio");
  const { data: own } = await supabase.from("workshops").select("id").eq("studio_id", profile.studio_id);
  const parsed = parseCouponForm(formData, (own ?? []).map((w) => w.id as string));
  if (!parsed.ok) redirect(`/dashboard?coupon_err=${encodeURIComponent(parsed.error)}#coupons`);
  const { error } = await supabase.from("coupons").insert({ ...parsed.row, studio_id: profile.studio_id, created_by: user?.id ?? null });
  revalidatePath("/dashboard");
  if (error) redirect(`/dashboard?coupon_err=${encodeURIComponent(error.code === "23505" ? "You already have a code with that name." : "Couldn't save the code. Try again.")}#coupons`);
  redirect("/dashboard?coupon=added#coupons");
}

/** Pauses or resumes a coupon, or deletes one that has never been used (row-level security refuses used ones). */
async function changeCoupon(formData: FormData) {
  "use server";
  const supabase = await getSupabase();
  const { profile } = await getViewer();
  if (!supabase || profile?.role !== "studio" || !profile.studio_id) redirect("/login?as=studio");
  const id = String(formData.get("id") ?? "");
  const op = String(formData.get("op") ?? "");
  if (op === "delete") {
    const { count } = await supabase.from("coupon_redemptions").select("id", { count: "exact", head: true }).eq("coupon_id", id);
    if (count) redirect(`/dashboard?coupon_err=${encodeURIComponent("A used code can't be deleted. Pause it instead.")}#coupons`);
    const { data: gone, error } = await supabase.from("coupons").delete().eq("id", id).eq("studio_id", profile.studio_id).select("id");
    if (error || !gone?.length) redirect(`/dashboard?coupon_err=${encodeURIComponent("Couldn't delete that code. Try again, or pause it instead.")}#coupons`);
  } else {
    const { data: changed, error } = await supabase.from("coupons").update({ active: op === "resume" }).eq("id", id).eq("studio_id", profile.studio_id).select("id");
    if (error || !changed?.length) redirect(`/dashboard?coupon_err=${encodeURIComponent("Couldn't change that code. Try again.")}#coupons`);
  }
  revalidatePath("/dashboard");
  redirect(`/dashboard?coupon=${op === "delete" ? "deleted" : op === "resume" ? "resumed" : "paused"}#coupons`);
}

type CouponRow = {
  id: string; code: string; kind: string; value: number; max_discount_inr: number | null; min_order_inr: number | null;
  valid_from: string | null; valid_until: string | null; max_uses: number | null; max_uses_per_email: number | null;
  workshop_ids: string[] | null; active: boolean; created_at: string;
};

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
  // Coupons and how much each has been used (only confirmed bookings count).
  const sbc = (await getSupabase())!;
  const [{ data: couponData }, { data: redemptionData }, { data: paidData }] = await Promise.all([
    sbc.from("coupons").select("id, code, kind, value, max_discount_inr, min_order_inr, valid_from, valid_until, max_uses, max_uses_per_email, workshop_ids, active, created_at").eq("studio_id", profile.studio_id).order("created_at", { ascending: false }),
    sbc.from("coupon_redemptions").select("coupon_id, discount_inr"),
    // Paid bookings for the revenue chart: only the columns it needs. Test bookings and free (₹0) bookings never count.
    sbc.from("bookings").select("amount_inr, paid_at, created_at").eq("studio_id", profile.studio_id).eq("status", "paid").gt("amount_inr", 0).gte("created_at", revenueWindowStart()).limit(5000),
  ]);
  const revenueWeeks = weeklyRevenue((paidData ?? []) as { amount_inr: number; paid_at: string | null; created_at: string }[]);
  const coupons = (couponData ?? []) as CouponRow[];
  const uses = new Map<string, { n: number; inr: number }>();
  for (const r of redemptionData ?? []) {
    const u = uses.get(r.coupon_id as string) ?? { n: 0, inr: 0 };
    uses.set(r.coupon_id as string, { n: u.n + 1, inr: u.inr + (r.discount_inr as number) });
  }
  const upcomingLive = workshops.filter((w) => w.status === "approved" && Date.parse(w.starts_at) > Date.now());
  const istDate = (iso: string | null) => (iso ? fmtDay(istDay(iso)) : null);
  const COUPON_OK: Record<string, string> = { added: "Code created. Share it with your dancers.", paused: "Code paused.", resumed: "Code is live again.", deleted: "Code deleted." };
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
  // Tiles count upcoming live workshops only, the same set the admin overview uses.
  const fill = avgFillPercent(upcomingLive);
  const tiles: [string | number, string][] = [
    [upcomingLive.length, "upcoming"],
    [bookings.length, "registrations"],
    [`₹${revenue.toLocaleString("en-IN")}`, "paid to you"],
    [upcomingLive.reduce((n, w) => n + w.interested, 0), "interested"],
    [upcomingLive.reduce((n, w) => n + w.seats_filled, 0), "spots filled"],
    [fill == null ? "–" : `${fill}%`, "avg fill"],
  ];
  const ciOpen = ciWorkshop ? checkInOpen(ciWorkshop.starts_at) : true;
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

        <div className="charts" id="analytics">
          <RevenueChart weeks={revenueWeeks} />
          <FillChart rows={upcomingFill(workshops)} />
        </div>

        <div className="sechead" style={{ marginTop: 28 }} id="checkin"><h2>Check-in</h2>
          {ciWorkshop && <span className="ci-count" aria-live="polite">{checkedIn} / {attendees.length} checked in</span>}</div>
        {workshops.length === 0 ? (
          <p className="fine">Publish a workshop and its bookings show up here on the day.</p>
        ) : (
          <div className="panel" style={{ display: "grid", gap: 12 }}>
            <form method="get" action="/dashboard#checkin" className="checkin-search">
              <label className="field">Workshop
                <select id="ci-w" name="w" defaultValue={ciId}>
                  {workshops.map((w) => <option key={w.id} value={w.id}>{fmtDay(istDay(w.starts_at))} · {istTime(w.starts_at)} · {w.choreographer_name} · {w.song || w.title}</option>)}
                </select>
              </label>
              <label className="field">Search<input id="ci-q" name="q" type="search" defaultValue={q} placeholder="Name, phone or ticket code" /></label>
              <button className="btn ghost" type="submit">Show</button>
              {ciId && <a className="btn ghost" href={`/api/v1/studio/workshops/${ciId}/attendees?format=csv`} download>Download list (CSV)</a>}
            </form>
            {ciMsg && <p className={sp.ci === "ok" ? "ok" : "err"} role="status">{ciMsg}</p>}
            <p className="fine">Scan a dancer&apos;s QR with your phone camera. It opens their ticket, where you can tap Check in.
              {!ciOpen && ciWorkshop && <> Check-in for this workshop opens {istWhen(checkInOpensAt(ciWorkshop.starts_at))}, {CHECK_IN_OPENS_HOURS} hours before the start.</>}</p>
            <div className="tablewrap" style={{ marginTop: 0 }}>
              <table>
                <thead><tr><th>Dancer</th><th>Ticket</th><th>Status</th><th></th></tr></thead>
                <tbody>
                  {shownAttendees.map((a) => (
                    <tr key={a.id}>
                      <td><b>{a.name}</b><span className="sub"><a href={`tel:${a.phone}`}>{a.phone}</a>{a.age ? ` · Age ${a.age}` : ""}</span></td>
                      <td><span className="mono-code" style={{ fontSize: 14 }}>{a.ticket_code}</span>{a.status === "test" && <span className="sub">{payStatus(a, testBookingsAllowed).label}</span>}</td>
                      <td>{a.checked_in_at ? <span className="pill live">In · {istTime(a.checked_in_at)}</span> : <span className="pill off">Not yet</span>}</td>
                      <td>
                        <form action={dashCheckIn}>
                          <input type="hidden" name="code" value={a.ticket_code} />
                          <input type="hidden" name="w" value={ciId} />
                          <input type="hidden" name="q" value={q} />
                          {a.checked_in_at
                            ? <><input type="hidden" name="undo" value="1" /><PendingButton className="btn ghost">Undo</PendingButton></>
                            : ciOpen ? <PendingButton pendingText="Checking in…">Check in</PendingButton> : <span className="sub">Not open yet</span>}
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
          {sp.err && <span className="err" role="alert">{sp.err === "overfill" ? "Filled can't be more than capacity." : "Couldn't save that. Try again."}</span>}</div>
        <div className="tablewrap" style={{ marginTop: 0 }}>
          <table>
            <thead><tr><th>When</th><th>Workshop</th><th>Interested</th><th>Filled / capacity</th><th></th></tr></thead>
            <tbody>
              {workshops.map((w) => (
                <tr key={w.id}>
                  <td>{fmtDay(istDay(w.starts_at))}<span className="sub">{fmtRange(w.starts_at, w.duration_minutes)}</span></td>
                  <td><span className="swatch" style={{ background: gradient(w.choreographer_name) }} /><b>{w.choreographer_name}</b><span className="sub">{workshopLine(w)}</span></td>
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

        <div className="sechead" style={{ marginTop: 28 }} id="coupons"><h2>Coupons</h2><span>you fund your own discounts</span></div>
        {sp.coupon && <p className="ok" role="status">{COUPON_OK[sp.coupon] ?? "Saved."}</p>}
        {sp.coupon_err && <p className="err" role="alert">{sp.coupon_err}</p>}
        {coupons.length > 0 && (
          <div className="tablewrap" style={{ marginTop: 0 }}>
            <table>
              <thead><tr><th>Code</th><th>Offer</th><th>Valid</th><th>Used</th><th>Given</th><th></th></tr></thead>
              <tbody>
                {coupons.map((c) => {
                  const u = uses.get(c.id) ?? { n: 0, inr: 0 };
                  const st = couponStatus(c);
                  return (
                    <tr key={c.id}>
                      <td><b className="mono-code" style={{ fontSize: 15 }}>{c.code}</b><span className="sub">{c.workshop_ids?.length ? `${c.workshop_ids.length} workshop${c.workshop_ids.length === 1 ? "" : "s"}` : "All workshops"}</span></td>
                      <td>{offerText(c)}<span className="sub">{c.max_uses_per_email ? `${c.max_uses_per_email} per person` : "No per-person limit"}</span></td>
                      <td>{istDate(c.valid_from) ?? "Now"} → {istDate(c.valid_until) ?? "no end"}</td>
                      <td>{u.n}{c.max_uses ? ` / ${c.max_uses}` : ""}</td>
                      <td>₹{u.inr.toLocaleString("en-IN")}</td>
                      <td>
                        <div className="row">
                          <span className={st.live ? "pill live" : "pill off"}>{st.label}</span>
                          <form action={changeCoupon}><input type="hidden" name="id" value={c.id} /><input type="hidden" name="op" value={c.active ? "pause" : "resume"} /><PendingButton className="btn ghost">{c.active ? "Pause" : "Resume"}</PendingButton></form>
                          {u.n === 0 && <form action={changeCoupon}><input type="hidden" name="id" value={c.id} /><input type="hidden" name="op" value="delete" /><PendingButton className="btn ghost" pendingText="Deleting…">Delete</PendingButton></form>}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
        <details className="panel" open={coupons.length === 0 || !!sp.coupon_err} style={{ marginTop: 12 }}>
          <summary><b>+ New code</b></summary>
          <form action={createCoupon} className="coupongrid" style={{ marginTop: 12 }}>
            <label className="field">Code<input id="cp-code" name="code" required minLength={3} maxLength={20} placeholder="DANCE20" autoCapitalize="characters" style={{ textTransform: "uppercase" }} /></label>
            <label className="field">Type<select id="cp-kind" name="kind" defaultValue="percent"><option value="percent">% off</option><option value="flat">₹ off</option></select></label>
            <label className="field">How much off<input id="cp-value" name="value" type="number" required min="1" inputMode="numeric" placeholder="20" /></label>
            <label className="field">Max discount ₹ (for % off)<input id="cp-cap" name="max_discount_inr" type="number" min="1" inputMode="numeric" placeholder="150" /></label>
            <label className="field">Minimum price ₹<input id="cp-min" name="min_order_inr" type="number" min="0" inputMode="numeric" placeholder="optional" /></label>
            <label className="field">Starts<input id="cp-from" name="valid_from" type="date" /></label>
            <label className="field">Ends<input id="cp-until" name="valid_until" type="date" /></label>
            <label className="field">Total uses<input id="cp-uses" name="max_uses" type="number" min="1" inputMode="numeric" placeholder="no limit" /></label>
            <label className="field">Uses per person<input id="cp-per" name="max_uses_per_email" type="number" min="1" inputMode="numeric" defaultValue={1} /></label>
            <fieldset className="field w4" style={{ border: 0, padding: 0, margin: 0 }}>
              <legend style={{ marginBottom: 6 }}>Works on</legend>
              <div className="row">
                <label className="row" style={{ fontWeight: 500, color: "var(--ink)" }}><input type="radio" name="scope" value="all" defaultChecked /> All my workshops</label>
                <label className="row" style={{ fontWeight: 500, color: "var(--ink)" }}><input type="radio" name="scope" value="some" /> Only these:</label>
              </div>
              {upcomingLive.length > 0 && (
                <div className="wspick" style={{ marginTop: 8 }}>
                  {upcomingLive.map((w) => <label key={w.id}><input type="checkbox" name="workshop_ids" value={w.id} />{fmtDay(istDay(w.starts_at))} · {w.choreographer_name}{w.song ? ` · ${w.song}` : ""}</label>)}
                </div>
              )}
            </fieldset>
            <p className="fine w4">Dancers type the code when booking. One code per booking. A code counts as used only when the booking is confirmed. Leave dates empty to start now with no end.</p>
            <div className="row w4"><PendingButton>Create code</PendingButton></div>
          </form>
        </details>

        <div className="sechead" style={{ marginTop: 28 }}><h2>Registrations</h2><span>{extra.payout_account_id ? "payments on" : testBookingsAllowed ? "online payment off · collect at the studio" : "payments not set up yet"}</span></div>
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
                  <td>{(() => { const ps = payStatus(b, testBookingsAllowed); return ps.label === "Free" ? <span className="pill live">Free</span> : <>₹{b.amount_inr.toLocaleString("en-IN")} <span className={`pill ${ps.tone}`}>{ps.label}</span></>; })()}{b.coupon_discount_inr ? <span className="sub">₹{b.coupon_discount_inr.toLocaleString("en-IN")} off with {b.coupon?.code ?? "a code"}</span> : null}</td>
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
