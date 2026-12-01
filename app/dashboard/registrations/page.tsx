import Link from "next/link";
import { getStudioWorkshops } from "@/lib/data";
import { defaultWorkshop, pickerOrder, requireStudioPage } from "@/lib/dashboard";
import { getRegistrations, matchesRegistration, type Registration } from "@/lib/studio-stats";
import { fmtDay, istDay } from "@/lib/format";
import { istTime, istWhen } from "@/lib/tickets";
import { testBookingsAllowed } from "@/lib/bookings";
import { payStatus } from "@/lib/pay-status";
import { SearchIcon } from "@/components/Icons";

export const dynamic = "force-dynamic";
export const metadata = { title: "Registrations · Dashboard · cueD" };

const SRC: Record<string, string> = { android: "Android", ios: "iOS" };

function Paid({ r }: { r: Registration }) {
  const ps = payStatus(r, testBookingsAllowed);
  return <span className={`pill ${ps.tone}`}>{ps.label}{ps.label !== "Free" && r.amount_inr ? ` · ₹${r.amount_inr.toLocaleString("en-IN")}` : ""}</span>;
}

/** Registrations tab: one workshop at a time, searchable. A wide table on desktop, compact cards on phones. */
export default async function RegistrationsTab({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const sp = await searchParams;
  const { studioId, db } = await requireStudioPage();
  const workshops = await getStudioWorkshops(studioId, 30);
  const id = workshops.some((w) => w.id === sp.w) ? sp.w! : defaultWorkshop(workshops);
  const w = workshops.find((x) => x.id === id);
  const all = w ? await getRegistrations(db, studioId, w.id) : [];
  const q = sp.q ?? "";
  const list = all.filter((r) => matchesRegistration(r, q));

  return (
    <>
      <div className="sechead" style={{ marginTop: 20 }} id="registrations"><h2>Registrations</h2>
        {w && <span>{all.length} confirmed</span>}</div>
      {!w ? (
        <p className="fine">No workshops in the last 30 days. <Link href="/submit">Publish one</Link> and its registrations show up here.</p>
      ) : (
        <div className="panel" style={{ display: "grid", gap: 12 }}>
          <form method="get" className="checkin-search">
            <label className="field">Workshop
              <select id="rg-w" name="w" defaultValue={w.id}>
                {pickerOrder(workshops).map((x) => <option key={x.id} value={x.id}>{fmtDay(istDay(x.starts_at))} · {istTime(x.starts_at)} · {x.choreographer_name}{x.song ? ` · ${x.song}` : ""}</option>)}
              </select>
            </label>
            <label className="field">Search<input id="rg-q" name="q" type="search" defaultValue={q} placeholder="Name, phone, email or ticket" /></label>
            <button className="btn ghost iconbtn" type="submit" aria-label="Search"><SearchIcon /></button>
            <a className="btn ghost" href={`/api/v1/studio/workshops/${w.id}/attendees?format=csv`} download>Download CSV</a>
            <Link className="btn ghost" href={`/dashboard/check-in?w=${w.id}&scan=1`}>Scan</Link>
          </form>
          <p className="wshead"><b>{w.choreographer_name}</b>{w.song ? ` · ♪ ${w.song}` : ""} · {istWhen(w.starts_at)} · {w.capacity ? `${w.seats_filled}/${w.capacity} filled` : `${w.seats_filled} filled`}</p>

          {list.length === 0 ? (
            <p className="fine">{all.length === 0 ? "No registrations for this workshop yet." : "No one matches that search."}</p>
          ) : (
            <>
              <div className="tablewrap regtable" style={{ marginTop: 0 }}>
                <table>
                  <thead><tr><th>Name</th><th>Age</th><th>Phone</th><th>Email</th><th>Ticket</th><th>Payment</th><th>Coupon</th><th>Booked</th><th>Checked in</th></tr></thead>
                  <tbody>
                    {list.map((r) => (
                      <tr key={r.id}>
                        <td><b>{r.name}</b>{r.source && SRC[r.source] ? <span className="sub">{SRC[r.source]} app</span> : null}</td>
                        <td>{r.age ?? "–"}</td>
                        <td><a href={`tel:${r.phone}`}>{r.phone}</a></td>
                        <td className="wrapcell"><a href={`mailto:${r.email}`}>{r.email}</a></td>
                        <td><span className="mono-code" style={{ fontSize: 13 }}>{r.ticket_code ?? "–"}</span></td>
                        <td><Paid r={r} /></td>
                        <td>{r.coupon_discount_inr ? <>{r.coupon?.code ?? "Code"}<span className="sub">₹{r.coupon_discount_inr.toLocaleString("en-IN")} off</span></> : "–"}</td>
                        <td>{fmtDay(istDay(r.created_at))}<span className="sub">{istTime(r.created_at)}</span></td>
                        <td>{r.checked_in_at ? <span className="pill live">In · {istTime(r.checked_in_at)}</span> : <span className="pill off">No</span>}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              <ul className="regcards">
                {list.map((r) => (
                  <li key={r.id}>
                    <div className="regline1"><b>{r.name}</b>{r.age ? <span className="fine">{r.age}</span> : null}<Paid r={r} />{r.checked_in_at && <span className="pill live">In</span>}</div>
                    <div className="regline2"><a href={`tel:${r.phone}`}>{r.phone}</a> · <a href={`mailto:${r.email}`}>{r.email}</a> · <span className="mono-code">{r.ticket_code ?? "–"}</span>
                      {r.coupon_discount_inr ? <> · {r.coupon?.code ?? "code"} −₹{r.coupon_discount_inr.toLocaleString("en-IN")}</> : null}</div>
                  </li>
                ))}
              </ul>
            </>
          )}
        </div>
      )}
    </>
  );
}
