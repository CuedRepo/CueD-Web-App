import { requireStudioPage } from "@/lib/dashboard";
import { getStudios } from "@/lib/data";
import { listEnrollments, type Enrollment } from "@/lib/regulars-server";
import { PLAN_LABEL, decisionMessage, whatsappTo } from "@/lib/regulars";
import { fmtINR } from "@/lib/format";
import { PendingButton } from "@/components/PendingButton";
import { KeepForm } from "@/components/KeepForm";
import { RegularsSubnav } from "../subnav";
import { confirmRequest, rejectRequest } from "../actions";

export const dynamic = "force-dynamic";
export const metadata = { title: "Join requests · Regulars · Dashboard · cueD" };

const REJECT_PICKS = ["Payment not received", "Wrong amount received", "Batch is full", "Class time changed"];
const STATUS: Record<Enrollment["status"], [string, string]> = {
  requested: ["To check", "due"], confirmed: ["Confirmed", "live"], rejected: ["Rejected", "off"], cancelled: ["Cancelled", "off"],
};
const sent = (iso: string) => new Date(iso).toLocaleString("en-IN", { timeZone: "Asia/Kolkata", day: "numeric", month: "short", hour: "numeric", minute: "2-digit" });

function RequestCard({ e, studio, justDecided }: { e: Enrollment; studio: string; justDecided: boolean }) {
  const [label, tone] = STATUS[e.status];
  const cls = e.class?.title ?? "your class";
  const paid = e.amount_inr > 0;
  return (
    <article className="panel reqcard" id={`e-${e.id}`}>
      <div className="who">
        <span className="apick-who"><b>{e.name}</b><small>+91 {e.phone.slice(0, 5)} {e.phone.slice(5)}{e.email ? ` · ${e.email}` : ""}</small></span>
        <span className={`pill ${tone}`}>{label}</span>
      </div>
      <dl>
        <dt>Class</dt><dd><b>{cls}</b></dd>
        <dt>Plan</dt><dd>{PLAN_LABEL[e.plan]}</dd>
        <dt>Amount</dt><dd><b>{fmtINR(e.amount_inr)}</b></dd>
        {paid && <><dt>Look for</dt><dd><b style={{ color: "var(--accent)", letterSpacing: ".04em" }}>{e.ref_code}</b> in the payment note</dd></>}
        {paid && <><dt>UTR</dt><dd>{e.utr ?? "Not given"}</dd></>}
        {e.starts_on && <><dt>First class</dt><dd>{e.starts_on}</dd></>}
        <dt>Sent</dt><dd>{sent(e.created_at)}</dd>
        {e.status === "rejected" && e.studio_note && <><dt>Your reason</dt><dd>{e.studio_note}</dd></>}
      </dl>
      <div className="row">
        <a className="btn ghost sm" href={whatsappTo(e.phone, `Hi ${e.name.split(" ")[0]}, ${studio} here, about your cueD request for ${cls} (${e.ref_code}).`)} target="_blank" rel="noopener noreferrer">WhatsApp</a>
        <a className="btn ghost sm" href={`tel:+91${e.phone}`}>Call</a>
        {e.status !== "requested" && (
          <a className={justDecided ? "btn sm" : "btn ghost sm"} href={whatsappTo(e.phone, decisionMessage(e, cls, studio))} target="_blank" rel="noopener noreferrer">
            {e.status === "confirmed" ? "Send confirmation on WhatsApp" : "Tell them on WhatsApp"}</a>
        )}
      </div>
      {e.status === "requested" && (
        <>
          <form action={confirmRequest} className="row">
            <input type="hidden" name="id" value={e.id} />
            <PendingButton pendingText="Confirming…">{paid ? `Payment received: confirm` : "Confirm trial"}</PendingButton>
            {paid && <span className="fine">Only after you&apos;ve seen {fmtINR(e.amount_inr)} with {e.ref_code} (or the UTR) in your bank or UPI app.</span>}
          </form>
          <details>
            <summary className="btn ghost sm" style={{ display: "inline-block" }}>Reject</summary>
            <KeepForm action={rejectRequest} className="sheet-form" style={{ marginTop: 10 }}>
              <input type="hidden" name="id" value={e.id} />
              <fieldset className="field" style={{ border: 0, padding: 0, margin: 0 }}>
                <legend style={{ marginBottom: 6 }}>Reason (the dancer sees this)</legend>
                {REJECT_PICKS.map((p, i) => <label key={p} className="row fine"><input type="radio" name="reason_pick" value={p} defaultChecked={i === 0} /> {p}</label>)}
              </fieldset>
              <label className="field">Or in your own words<input name="reason_text" maxLength={300} placeholder="Optional" /></label>
              <div><PendingButton className="btn ghost" pendingText="Rejecting…">Reject request</PendingButton></div>
            </KeepForm>
          </details>
        </>
      )}
    </article>
  );
}

/** Join requests: dancers who joined a regular class and paid the studio directly. Waiting first, then 60 days of decided ones. */
export default async function JoinRequests({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const sp = await searchParams;
  const { studioId, db } = await requireStudioPage();
  const [list, studios] = await Promise.all([listEnrollments(db, studioId), getStudios()]);
  if (!list) return <div className="panel" style={{ marginTop: 20 }}><p>Regulars need migration 0038 in Supabase first.</p></div>;
  const studio = studios.find((s) => s.id === studioId)?.name ?? "the studio";
  const { waiting, decided } = list;
  return (
    <>
      <RegularsSubnav on="requests" waiting={waiting.length} />
      <div className="sechead" style={{ marginTop: 16 }} id="requests"><h2>Join requests</h2><span>{waiting.length} to check</span></div>
      <div className="panel" style={{ marginBottom: 12 }}>
        <p className="fine" style={{ margin: 0 }}><b>How to check a payment:</b> open your bank or UPI app and look for the amount with the note (like <b>CUED-7F3K</b>) or the UTR the dancer gave. Found it? Confirm. Not there after a day? Reject with a reason. Then send the dancer the WhatsApp message we fill in for you.</p>
      </div>
      {sp.done && <p className="ok" role="status">{sp.done === "confirmed" ? "Confirmed. Now send the dancer the confirmation on WhatsApp (button below)." : "Rejected. Let the dancer know on WhatsApp (button below)."}</p>}
      {sp.err && <p className="err" role="alert">{sp.err}</p>}
      {waiting.length === 0 && <p className="fine">Nothing to check right now.</p>}
      <div className="hallist">{waiting.map((e) => <RequestCard key={e.id} e={e} studio={studio} justDecided={false} />)}</div>
      {decided.length > 0 && (
        <>
          <div className="sechead" style={{ marginTop: 24 }}><h2>Last 60 days</h2><span>{decided.length}</span></div>
          <div className="hallist">{decided.map((e) => <RequestCard key={e.id} e={e} studio={studio} justDecided={sp.id === e.id} />)}</div>
        </>
      )}
    </>
  );
}
