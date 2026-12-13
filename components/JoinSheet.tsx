"use client";

import { useEffect, useRef, useState } from "react";
import QRCode from "qrcode";
import { cleanPhone, planOptions, upiLink, type PaymentInfo, type Plan, type RegularClassInput } from "@/lib/regulars";
import { fmtDay, fmtINR } from "@/lib/format";
import { fmtClock } from "@/lib/venues";

export type JoinClass = Pick<RegularClassInput, "title" | "price_monthly_inr" | "price_dropin_inr" | "trial_price_inr" | "pack_classes" | "pack_price_inr"> & {
  id: string; when: string; next: { day: string; starts: string } | null;
};
type Step = "plan" | "details" | "pay" | "done";
type Pay = { studio: string; payment: PaymentInfo; ref_code: string };
const PLAN_NOTE: Record<Plan, string> = { trial: "One class, then decide", monthly: "Every class this month", dropin: "One class", pack: "Use them as you like" };

/**
 * Joining a regular class: pick a plan, give a name and phone (no account), pay the studio directly by UPI or bank
 * transfer with a reference in the note, then send the UTR. The studio checks its bank and confirms.
 * Free trials skip the payment. Paid plans are only offered when the studio has payment details (`payments`).
 */
export function JoinSheet({ c, studio, payments, onClose }: { c: JoinClass; studio: string; payments: boolean; onClose: () => void }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const plans = planOptions(c).filter((p) => p.amount_inr === 0 || payments);
  const [plan, setPlan] = useState<Plan>(plans[0]?.plan ?? "monthly");
  const [step, setStep] = useState<Step>("plan");
  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const [utr, setUtr] = useState("");
  const [pay, setPay] = useState<Pay | null>(null);
  const [qr, setQr] = useState("");
  const [copied, setCopied] = useState(false);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const [done, setDone] = useState<{ ref_code: string; starts_on: string | null } | null>(null);
  const chosen = plans.find((p) => p.plan === plan) ?? plans[0];
  const amount = chosen?.amount_inr ?? 0;
  const free = amount === 0;
  const steps: Step[] = free ? ["plan", "details", "done"] : ["plan", "details", "pay", "done"];
  const link = pay?.payment.upi_id ? upiLink({ upi_id: pay.payment.upi_id, payee_name: pay.payment.payee_name, amount_inr: amount, note: pay.ref_code }) : "";

  useEffect(() => { dialog.current?.showModal(); }, []);
  // A UPI QR with the amount and the note filled in; the studio's own QR is the fallback when there's no UPI ID.
  useEffect(() => { if (link) QRCode.toDataURL(link, { margin: 1, width: 240 }).then(setQr).catch(() => setQr("")); }, [link]);

  async function toPay() {
    setErr(""); setBusy(true);
    try {
      const res = await fetch(`/api/v1/regulars/${c.id}/payment`);
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error?.message ?? "Couldn't load the payment details. Try again.");
      setPay(data as Pay); setStep("pay");
    } catch (e) { setErr((e as Error).message); } finally { setBusy(false); }
  }

  async function send() {
    setErr(""); setBusy(true);
    try {
      const res = await fetch("/api/v1/regulars/join", {
        method: "POST", headers: { "content-type": "application/json" },
        body: JSON.stringify({ class_id: c.id, plan, name, phone, utr: free ? null : utr, ref_code: pay?.ref_code }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error?.message ?? "Couldn't send your request. Try again.");
      setDone({ ref_code: data.ref_code, starts_on: data.starts_on ?? null });
      setStep("done");
    } catch (e) { setErr((e as Error).message); } finally { setBusy(false); }
  }

  const phoneOk = !!cleanPhone(phone);
  const detailsOk = !!name.trim() && phoneOk;
  const first = c.next ? `${fmtDay(c.next.day)}, ${fmtClock(c.next.starts)}` : null;

  return (
    <dialog ref={dialog} className="sheet joinsheet" onClose={onClose} aria-labelledby="join-title"
      onClick={(e) => { if (e.target === e.currentTarget) dialog.current?.close(); }}>
      <div className="sheet-head" style={{ background: "var(--stage)" }}>
        <button type="button" className="sheet-x" onClick={() => dialog.current?.close()} aria-label="Close">×</button>
        <p>Step {steps.indexOf(step) + 1} of {steps.length} · {studio}</p>
        <h2 id="join-title">Join {c.title}</h2>
        <p>{c.when}</p>
      </div>
      <div className="sheet-body">
        {step === "plan" && (
          <div className="sheet-form">
            <fieldset className="planpick">
              <legend>Pick a plan</legend>
              {plans.map((p) => (
                <label key={p.plan} className={p.plan === plan ? "on" : undefined}>
                  <input type="radio" name="plan" value={p.plan} checked={p.plan === plan} onChange={() => setPlan(p.plan)} />
                  <span><b>{p.label}</b><small>{PLAN_NOTE[p.plan]}</small></span>
                  <b>{fmtINR(p.amount_inr)}</b>
                </label>
              ))}
            </fieldset>
            {first && <p className="fine">Next class: <b>{first}</b></p>}
            <button type="button" className="btn" onClick={() => setStep("details")}>Continue</button>
          </div>
        )}

        {step === "details" && (
          <form className="sheet-form" onSubmit={(e) => { e.preventDefault(); if (!detailsOk) return; if (free) send(); else toPay(); }}>
            <p className="fine" style={{ margin: 0 }}>No account needed. {studio} uses these to confirm your spot.</p>
            <label className="field">Your name<input value={name} onChange={(e) => setName(e.target.value)} required autoComplete="name" maxLength={80} /></label>
            <label className="field">Phone (WhatsApp)<input value={phone} onChange={(e) => setPhone(e.target.value)} required type="tel" inputMode="tel" autoComplete="tel"
              placeholder="10-digit mobile" aria-invalid={!!phone && !phoneOk} aria-describedby="join-phone-err" /></label>
            {phone && !phoneOk && <p id="join-phone-err" className="err">Enter a 10-digit mobile number.</p>}
            {err && <p className="err" role="alert">{err}</p>}
            <div className="row">
              <button type="button" className="btn ghost" onClick={() => setStep("plan")}>Back</button>
              <button type="submit" className="btn" disabled={!detailsOk || busy}>{busy ? "One moment…" : free ? "Request free trial" : "Continue to payment"}</button>
            </div>
          </form>
        )}

        {step === "pay" && pay && (
          <form className="sheet-form" onSubmit={(e) => { e.preventDefault(); send(); }}>
            <p className="paynote">You&apos;re paying <b>{pay.payment.payee_name}</b> directly. cueD doesn&apos;t receive or hold this money.</p>
            <dl className="paysum">
              <div className="tot"><dt>Amount</dt><dd>{fmtINR(amount)}</dd></div>
              <div><dt>Payment note</dt><dd><b className="refcode">{pay.ref_code}</b></dd></div>
            </dl>
            {(qr || pay.payment.qr_url) && (
              // eslint-disable-next-line @next/next/no-img-element -- a data: QR we just drew, or the studio's own upload
              <img className="joinqr" src={qr || pay.payment.qr_url!} alt={`UPI QR code to pay ${pay.payment.payee_name}`} width={200} height={200} />
            )}
            {pay.payment.upi_id && (
              <>
                <p className="row" style={{ margin: 0 }}><span className="fine">UPI ID</span> <b>{pay.payment.upi_id}</b>
                  <button type="button" className="btn ghost sm" onClick={() => { navigator.clipboard?.writeText(pay.payment.upi_id!); setCopied(true); }}>{copied ? "Copied" : "Copy"}</button></p>
                <a className="btn" href={link}>Pay with a UPI app</a>
                <p className="fine" style={{ margin: 0 }}>On your phone this opens GPay, PhonePe or Paytm with the amount and note filled in. On a computer, scan the QR.{!qr && pay.payment.qr_url ? ` If you scan the studio's QR, type ${fmtINR(amount)} and the note ${pay.ref_code} yourself.` : ""}</p>
              </>
            )}
            {!pay.payment.upi_id && pay.payment.qr_url && <p className="fine" style={{ margin: 0 }}>Scan the QR, pay {fmtINR(amount)} and add the note <b>{pay.ref_code}</b>.</p>}
            {pay.payment.bank_account_no && (
              <details className="bankbox">
                <summary>Pay by bank transfer instead</summary>
                <dl className="paysum">
                  {pay.payment.bank_account_name && <div><dt>Name</dt><dd>{pay.payment.bank_account_name}</dd></div>}
                  <div><dt>Account</dt><dd>{pay.payment.bank_account_no}</dd></div>
                  <div><dt>IFSC</dt><dd>{pay.payment.bank_ifsc}</dd></div>
                  <div><dt>Remark</dt><dd>{pay.ref_code}</dd></div>
                </dl>
              </details>
            )}
            <label className="field">UTR / transaction ID<input value={utr} onChange={(e) => setUtr(e.target.value)} required inputMode="text" autoComplete="off"
              placeholder="12-digit reference from your app" maxLength={40} /></label>
            <p className="fine" style={{ margin: 0 }}>After paying, copy the UTR (or UPI transaction ID) from your payment app so {pay.studio} can find it.</p>
            {err && <p className="err" role="alert">{err}</p>}
            <div className="row">
              <button type="button" className="btn ghost" onClick={() => setStep("details")}>Back</button>
              <button type="submit" className="btn" disabled={utr.replace(/\s/g, "").length < 6 || busy}>{busy ? "Sending…" : `I've paid ${fmtINR(amount)}`}</button>
            </div>
          </form>
        )}

        {step === "done" && done && (
          <div className="sheet-form center" style={{ padding: 0 }}>
            <p className="doneicon" aria-hidden="true">✓</p>
            <h3 style={{ margin: 0 }}>{free ? "Trial requested" : "Payment sent for checking"}</h3>
            <p style={{ margin: 0 }}>{free
              ? `${studio} will confirm your trial on WhatsApp.`
              : `${studio} will look for ${fmtINR(amount)} with the note ${done.ref_code} and confirm, usually within a day.`}</p>
            <p className="fine" style={{ margin: 0 }}>Reference <b className="refcode">{done.ref_code}</b> · Pending{done.starts_on ? ` · first class ${fmtDay(done.starts_on)}` : ""}</p>
            <p className="fine" style={{ margin: 0 }}>Keep the reference. If you hear nothing in a day, WhatsApp the studio with it.</p>
            <button type="button" className="btn" onClick={() => dialog.current?.close()}>Done</button>
          </div>
        )}
      </div>
    </dialog>
  );
}
