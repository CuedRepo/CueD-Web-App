import Link from "next/link";
import { redirect } from "next/navigation";
import { after } from "next/server";
import { revalidatePath } from "next/cache";
import { requireStudioAction, requireStudioPage } from "@/lib/dashboard";
import { declineRequest, listStudioRequests, type StudioRequest } from "@/lib/requests-server";
import { DECLINE_PICKS, STATUS_LABEL, declineReason } from "@/lib/requests";
import { notifyArtistOfReply } from "@/lib/notify";
import { fmtDay, fmtRange, istDay } from "@/lib/format";
import { cleanWhatsapp } from "@/lib/studio-profile";
import { gradient, initials } from "@/lib/styles";
import { PendingButton } from "@/components/PendingButton";

export const dynamic = "force-dynamic";
export const metadata = { title: "Requests · Dashboard · cueD" };

/** Declines a request with a reason the artist sees (the studio comes from the login). */
async function decline(formData: FormData) {
  "use server";
  const { db } = await requireStudioAction();
  const id = String(formData.get("id") ?? "");
  const r = await declineRequest(db, id, declineReason(Object.fromEntries(formData)));
  revalidatePath("/dashboard", "layout");
  if ("error" in r) redirect(`/dashboard/requests?err=${encodeURIComponent(r.error)}#r-${id}`);
  after(() => notifyArtistOfReply(id));
  redirect("/dashboard/requests?declined=1");
}

const hours = (m: number) => (m % 60 ? `${Math.floor(m / 60)}h 30m` : `${m / 60}h`);

function RequestCard({ r }: { r: StudioRequest }) {
  const a = r.artist;
  const [label, tone] = STATUS_LABEL[r.status];
  const wa = cleanWhatsapp(r.contacts?.whatsapp ?? r.contacts?.phone);
  const msg = a ? `Hi ${a.name.split(" ")[0]}, it's about your cueD workshop request for ${fmtDay(istDay(r.starts_at))}.` : "";
  return (
    <article className="panel reqcard" id={`r-${r.id}`}>
      <div className="who">
        {a?.photo_url
          // eslint-disable-next-line @next/next/no-img-element
          ? <img className="apick-av" src={a.photo_url} alt="" width={36} height={36} loading="lazy" />
          : <span className="apick-av" style={{ background: gradient(a?.name ?? "Artist") }} aria-hidden="true">{initials(a?.name ?? "A")}</span>}
        <span className="apick-who"><b>{a?.name ?? "Artist"}</b><small>{a?.instagram ? `@${a.instagram} · ` : ""}<span className="apick-code">{a?.code}</span></small></span>
        <span className={`pill ${tone}`}>{label}</span>
      </div>
      <dl>
        <dt>When</dt><dd><b>{fmtDay(istDay(r.starts_at))}</b>, {fmtRange(r.starts_at, r.duration_minutes)} ({hours(r.duration_minutes)})</dd>
        <dt>Hall</dt><dd>{r.hall?.name ?? "–"}</dd>
        {r.song && <><dt>Song</dt><dd>{r.song}</dd></>}
        <dt>Price</dt><dd>{r.suggested_price_inr != null ? `₹${r.suggested_price_inr.toLocaleString("en-IN")} suggested` : "Not suggested"}</dd>
        {r.max_slots != null && <><dt>Max slots</dt><dd>{r.max_slots}</dd></>}
        {r.note && <><dt>Note</dt><dd>{r.note}</dd></>}
        {r.status === "declined" && r.studio_reply && <><dt>Your reason</dt><dd>{r.studio_reply}</dd></>}
      </dl>
      <div className="row">
        {wa && <a className="btn ghost sm" href={`https://wa.me/${wa}?text=${encodeURIComponent(msg)}`} target="_blank" rel="noopener noreferrer">WhatsApp</a>}
        {r.contacts?.phone && <a className="btn ghost sm" href={`tel:${r.contacts.phone}`}>Call</a>}
        {a?.code && <Link className="btn ghost sm" href={`/dashboard/artists/${a.code}`}>View profile</Link>}
        {a?.instagram && <a className="btn ghost sm" href={`https://www.instagram.com/${a.instagram}/`} target="_blank" rel="noopener noreferrer">Instagram</a>}
        {r.status === "accepted" && r.workshop_id && <Link className="btn ghost sm" href={`/submit?id=${r.workshop_id}`}>Open the workshop</Link>}
      </div>
      {r.status === "pending" && (
        <>
          <div className="row"><Link className="btn" href={`/submit?request=${r.id}`}>Accept</Link><span className="fine">Opens the New workshop form, filled in. The request is accepted when you save.</span></div>
          <details>
            <summary className="btn ghost sm" style={{ display: "inline-block" }}>Decline</summary>
            <form action={decline} className="sheet-form" style={{ marginTop: 10 }}>
              <input type="hidden" name="id" value={r.id} />
              <fieldset className="field" style={{ border: 0, padding: 0, margin: 0 }}>
                <legend style={{ marginBottom: 6 }}>Reason (the artist sees this)</legend>
                {DECLINE_PICKS.map((p, i) => <label key={p} className="row fine"><input type="radio" name="reply_pick" value={p} defaultChecked={i === 0} /> {p}</label>)}
              </fieldset>
              <label className="field">Or in your own words<input name="reply" maxLength={300} placeholder="Optional" /></label>
              <div><PendingButton className="btn ghost" pendingText="Declining…">Decline request</PendingButton></div>
            </form>
          </details>
        </>
      )}
    </article>
  );
}

/** Requests tab: artists asking to run a workshop in this studio's halls. Pending first, then the last 30 days. */
export default async function RequestsTab({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const sp = await searchParams;
  const { studioId, db } = await requireStudioPage();
  const { pending, answered } = await listStudioRequests(db, studioId);
  return (
    <>
      <div className="sechead" style={{ marginTop: 20 }} id="requests"><h2>Requests</h2><span>{pending.length} waiting</span></div>
      <p className="fine" style={{ marginBottom: 12 }}>Artists on cueD asking to run a workshop in your halls. Accept to publish it as a workshop, or decline with a reason.</p>
      {sp.declined && <p className="ok" role="status">Declined. We&apos;ve let the artist know.</p>}
      {sp.accepted && <p className="ok" role="status">Accepted. The workshop is live and we&apos;ve emailed the artist.</p>}
      {sp.err && <p className="err" role="alert">{sp.err}</p>}
      {pending.length === 0 && <p className="fine">No requests waiting. Artists see your halls&apos; free times once you&apos;ve set them under <Link href="/dashboard/halls">Halls</Link>.</p>}
      <div className="hallist">{pending.map((r) => <RequestCard key={r.id} r={r} />)}</div>
      {answered.length > 0 && (
        <>
          <div className="sechead" style={{ marginTop: 24 }}><h2>Last 30 days</h2><span>{answered.length}</span></div>
          <div className="hallist">{answered.map((r) => <RequestCard key={r.id} r={r} />)}</div>
        </>
      )}
    </>
  );
}
