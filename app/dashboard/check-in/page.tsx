import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { getStudioWorkshops } from "@/lib/data";
import { defaultWorkshop, pickerOrder, requireStudioAction, requireStudioPage } from "@/lib/dashboard";
import { fmtDay, istDay } from "@/lib/format";
import { PendingButton } from "@/components/PendingButton";
import { getAttendees, matchesSearch, type Attendee } from "@/lib/attendees";
import { CHECK_IN_OPENS_HOURS, checkInClosed, checkInMessage, checkInOpen, checkInOpensAt, istTime, istWhen, normalizeCode, type CheckInResult } from "@/lib/tickets";
import { testBookingsAllowed } from "@/lib/bookings";
import { payStatus } from "@/lib/pay-status";
import { ScanCheckIn } from "@/components/ScanCheckIn";
import { SearchIcon } from "@/components/Icons";

export const dynamic = "force-dynamic";
export const metadata = { title: "Check-in · Dashboard · cueD" };

/** Checks a dancer in (or undoes it). The RPC checks the ticket belongs to this studio. */
async function dashCheckIn(formData: FormData) {
  "use server";
  const { db } = await requireStudioAction();
  const undo = formData.get("undo") === "1";
  const { data } = await db.rpc("check_in_ticket", { p_code: normalizeCode(formData.get("code")), p_undo: undo }).maybeSingle();
  const r = (data ?? { status: "not_found", name: null }) as CheckInResult;
  const q = new URLSearchParams({ w: String(formData.get("w") ?? ""), ci: r.status, who: r.name ?? "" });
  if (undo) q.set("undo", "1");
  if (formData.get("q")) q.set("q", String(formData.get("q")));
  revalidatePath("/dashboard", "layout");
  redirect(`/dashboard/check-in?${q}`);
}

/** Check-in tab: the chosen workshop's confirmed dancers, searchable by name, phone or ticket code. */
export default async function CheckInTab({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const sp = await searchParams;
  const { studioId, db } = await requireStudioPage();
  // Only workshops that haven't ended: check-in closes at the end time (the database refuses after that too).
  const all = await getStudioWorkshops(studioId);
  const workshops = all.filter((w) => !checkInClosed(w));
  const ended = all.length - workshops.length;
  const ciId = workshops.some((w) => w.id === sp.w) ? sp.w! : defaultWorkshop(workshops);
  const ciWorkshop = workshops.find((w) => w.id === ciId);
  const attendees: Attendee[] = ciId ? await getAttendees(db, ciId) : [];
  const checkedIn = attendees.filter((a) => a.checked_in_at).length;
  const q = sp.q ?? "";
  const shown = attendees.filter((a) => matchesSearch(a, q));
  const ciMsg = sp.ci ? checkInMessage({ status: sp.ci as CheckInResult["status"], name: sp.who ?? null, checked_in_at: attendees.find((a) => a.name === sp.who)?.checked_in_at ?? null }, sp.undo === "1") : null;
  const ciOpen = ciWorkshop ? checkInOpen(ciWorkshop.starts_at) : true;
  const ciClosed = ciWorkshop ? checkInClosed(ciWorkshop) : false;
  return (
    <>
      <div className="sechead" style={{ marginTop: 20 }} id="checkin"><h2>Check-in</h2>
        {ciWorkshop && <span className="ci-count" aria-live="polite">{checkedIn} / {attendees.length} checked in</span>}</div>
      {workshops.length > 0 && (
        <div className="scanrow">
          <ScanCheckIn
            pickedId={ciId ?? null}
            workshops={workshops.map((w) => ({ id: w.id, label: `${w.choreographer_name} · ${fmtDay(istDay(w.starts_at))} ${istTime(w.starts_at)}` }))}
            initial={ciWorkshop ? { checked_in: checkedIn, total: attendees.length } : null}
            autoOpen={sp.scan === "1"}
          />
          <p className="fine">Scan a ticket to check the dancer in.</p>
        </div>
      )}
      {workshops.length === 0 ? (
        <p className="fine">{ended ? "No workshops to check in right now. Check-in closes when a workshop ends." : "No workshops yet."}</p>
      ) : (
        <div className="panel" style={{ display: "grid", gap: 12 }}>
          <form method="get" className="checkin-search">
            <label className="field">Workshop
              <select id="ci-w" name="w" defaultValue={ciId}>
                {pickerOrder(workshops).map((w) => <option key={w.id} value={w.id}>{fmtDay(istDay(w.starts_at))} · {istTime(w.starts_at)} · {w.choreographer_name} · {w.song || w.title}</option>)}
              </select>
            </label>
            <label className="field">Search<input id="ci-q" name="q" type="search" defaultValue={q} placeholder="Name, phone or ticket code" /></label>
            <button className="btn ghost iconbtn" type="submit" aria-label="Search"><SearchIcon /></button>
            {ciId && <a className="btn ghost" href={`/api/v1/studio/workshops/${ciId}/attendees?format=csv`} download>Download list (CSV)</a>}
          </form>
          {ciMsg && <p className={sp.ci === "ok" ? "ok" : "err"} role="status">{ciMsg}</p>}
          <p className="fine">Any phone camera can open a ticket too. Check-in closes when the workshop ends.
            {!ciOpen && ciWorkshop && <> Check-in opens {istWhen(checkInOpensAt(ciWorkshop.starts_at))}, {CHECK_IN_OPENS_HOURS} hours before the start.</>}</p>
          <div className="tablewrap" style={{ marginTop: 0 }}>
            <table>
              <thead><tr><th>Dancer</th><th>Ticket</th><th>Status</th><th></th></tr></thead>
              <tbody>
                {shown.map((a) => (
                  <tr key={a.id}>
                    <td><b>{a.name}</b><span className="sub"><a href={`tel:${a.phone}`}>{a.phone}</a>{a.age ? ` · Age ${a.age}` : ""}</span></td>
                    <td><span className="mono-code" style={{ fontSize: 14 }}>{a.ticket_code}</span>{a.status === "test" && <span className={`pill ${payStatus(a, testBookingsAllowed).tone}`}>{payStatus(a, testBookingsAllowed).label}</span>}</td>
                    <td>{a.checked_in_at ? <span className="pill live">In · {istTime(a.checked_in_at)}</span> : <span className="pill off">Not yet</span>}</td>
                    <td>
                      <form action={dashCheckIn}>
                        <input type="hidden" name="code" value={a.ticket_code} />
                        <input type="hidden" name="w" value={ciId} />
                        <input type="hidden" name="q" value={q} />
                        {ciClosed ? <span className="sub">Closed</span>
                          : a.checked_in_at
                          ? <><input type="hidden" name="undo" value="1" /><PendingButton className="btn ghost">Undo</PendingButton></>
                          : ciOpen ? <PendingButton pendingText="Checking in…">Check in</PendingButton> : <span className="sub">Not open yet</span>}
                      </form>
                    </td>
                  </tr>
                ))}
                {shown.length === 0 && <tr><td colSpan={4} className="sub">{attendees.length === 0 ? "No confirmed bookings for this workshop yet." : "No one matches that search."}</td></tr>}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </>
  );
}
