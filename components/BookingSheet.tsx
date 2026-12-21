"use client";

import { useEffect, useRef, useState } from "react";
import type { Workshop } from "@/lib/types";
import { dayParts, fmtINR, fmtRange } from "@/lib/format";
import { gradient } from "@/lib/styles";
import { artistNames } from "@/lib/collab";
import { track } from "@/lib/track";
import { cardFocus, cardImage } from "@/lib/studio-profile";
import { convenienceFee } from "@/lib/fees";
import { priceNow } from "@/lib/price-tiers";
import { policyText } from "@/lib/policy";
import { PolicyText } from "./PolicyText";
import { SAMPLE_TICKET_CODE } from "@/lib/tickets";

type Step = "form" | "test-pay" | "working" | "done" | "error";
type StartResponse = {
  error?: { message: string };
  mode?: "preview" | "free" | "test" | "razorpay" | "cashfree";
  cashfree?: { order_id: string; payment_session_id: string; environment: "sandbox" | "production" } | null;
  booking_id?: string | null;
  razorpay?: { key_id: string; order_id: string; amount: number; currency: string; name: string; description: string; prefill: Record<string, string> } | null;
};
type RazorpayResult = { razorpay_order_id: string; razorpay_payment_id: string; razorpay_signature: string };
declare global {
  interface Window {
    Razorpay?: new (opts: Record<string, unknown>) => { open: () => void; on: (e: string, cb: () => void) => void };
    Cashfree?: (opts: { mode: string }) => { checkout: (o: { paymentSessionId: string; redirectTarget: string }) => Promise<{ error?: { message?: string } }> };
  }
}

function loadScript(src: string, ready: () => boolean) {
  return new Promise<void>((resolve, reject) => {
    if (ready()) return resolve();
    const s = document.createElement("script");
    s.src = src;
    s.onload = () => resolve();
    s.onerror = () => reject(new Error("Couldn't load the payment window."));
    document.body.appendChild(s);
  });
}

/** Names: letters, spaces and . ' - only (any language). Email: needs a domain ending like .com or .in. */
const NAME_RE = "[\\p{L}][\\p{L}\\p{M} .'\\-]{0,79}";
const EMAIL_RE = "[^@\\s]+@[^@\\s]+\\.[A-Za-z]{2,}";

export function BookingSheet({ w, onClose, onBooked }: { w: Workshop; onClose: () => void; onBooked?: () => void }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [step, setStep] = useState<Step>("form");
  const [msg, setMsg] = useState("");
  const [booking, setBooking] = useState<StartResponse | null>(null);
  const [name, setName] = useState("");
  const [agreed, setAgreed] = useState(false);
  const [ticket, setTicket] = useState<string | null>(null);
  const d = dayParts(w.starts_at);
  const poster = cardImage(w);
  // Coupon: checked on the server (POST /api/v1/coupons/validate) and again when the booking starts.
  const [codeOpen, setCodeOpen] = useState(false);
  const [codeInput, setCodeInput] = useState("");
  const [codeErr, setCodeErr] = useState("");
  const [applying, setApplying] = useState(false);
  const [applied, setApplied] = useState<{ code: string; coupon_discount_inr: number; fee_inr: number; total_inr: number } | null>(null);
  // The price that holds now (early bird / phase tiers, lib/price-tiers.ts); the server works it out again on booking.
  const priced = priceNow(w);
  const price = priced.price ?? 0;
  const fee = applied ? applied.fee_inr : convenienceFee(priced.price);
  const total = applied ? applied.total_inr : price + fee;
  const form = useRef<HTMLFormElement>(null);

  async function applyCode() {
    const code = codeInput.trim();
    if (!code) return;
    setApplying(true); setCodeErr("");
    const email = (form.current?.elements.namedItem("email") as HTMLInputElement | null)?.value ?? "";
    const res = await fetch("/api/v1/coupons/validate", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ code, items: [w.id], email }) }).catch(() => null);
    const data = res ? await res.json().catch(() => ({})) : {};
    setApplying(false);
    if (!res?.ok) { setApplied(null); setCodeErr(data.error?.message ?? "Couldn't check that code. Try again."); return; }
    setApplied({ code: data.code, coupon_discount_inr: data.coupon_discount_inr, fee_inr: data.fee_inr, total_inr: data.total_inr });
  }
  const removeCode = () => { setApplied(null); setCodeInput(""); setCodeErr(""); };

  const [me, setMe] = useState<{ full_name?: string; phone?: string; email?: string; age?: number; role?: string } | null>(null);
  // Until we know who's signed in, show nothing: a studio login must never see the form flash before its "can't book" note.
  const [meLoaded, setMeLoaded] = useState(false);
  useEffect(() => {
    dialog.current?.showModal();
    // Signed-in dancers get their saved details filled in; guests just type them.
    fetch("/api/v1/me").then((r) => (r.ok ? r.json() : null)).then((j) => j?.data && setMe(j.data)).catch(() => {}).finally(() => setMeLoaded(true));
  }, []);

  async function confirm(extra: Partial<RazorpayResult> = {}, bookingId = booking?.booking_id) {
    setStep("working");
    const res = await fetch(`/api/v1/bookings/${bookingId}/confirm`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(extra) });
    const data = (await res.json().catch(() => ({}))) as { error?: { message?: string }; ticket_code?: string | null };
    if (!res.ok) { setMsg(data.error?.message ?? "Something went wrong."); setStep("error"); return; }
    setTicket(typeof data.ticket_code === "string" ? data.ticket_code : null);
    setStep("done");
    track("booking_completed", w, { amount_inr: total });
    onBooked?.();
  }

  async function start(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const fd = new FormData(e.currentTarget);
    setName(String(fd.get("name") ?? ""));
    setStep("working");
    if (w.is_sample) { setBooking({ mode: "preview" }); setStep("done"); onBooked?.(); return; }
    const res = await fetch("/api/v1/bookings", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ workshop_id: w.id, name: fd.get("name"), phone: fd.get("phone"), email: fd.get("email"), age: Number(fd.get("age")), accept_policy: agreed, coupon_code: applied?.code ?? null }),
    });
    const data = (await res.json().catch(() => ({}))) as StartResponse;
    if (!res.ok || data.error) { setMsg(data.error?.message ?? "Something went wrong."); setStep("error"); return; }
    setBooking(data);
    if (data.mode === "preview") { setStep("done"); onBooked?.(); return; }
    if (data.mode === "free") { await confirm({}, data.booking_id); return; }
    if (data.mode === "test") { setStep("test-pay"); return; }
    if (data.mode === "cashfree") {
      try {
        await loadScript("https://sdk.cashfree.com/js/v3/cashfree.js", () => !!window.Cashfree);
        const cf = window.Cashfree!({ mode: data.cashfree!.environment });
        const result = await cf.checkout({ paymentSessionId: data.cashfree!.payment_session_id, redirectTarget: "_modal" });
        if (result.error) { setMsg(result.error.message ?? "The payment didn't go through. You haven't been charged."); setStep("error"); return; }
        await confirm({}, data.booking_id); // the server checks with Cashfree that it's paid
      } catch (err) {
        setMsg((err as Error).message); setStep("error");
      }
      return;
    }
    try {
      await loadScript("https://checkout.razorpay.com/v1/checkout.js", () => !!window.Razorpay);
      const o = data.razorpay!;
      const rzp = new window.Razorpay!({
        key: o.key_id,
        order_id: o.order_id,
        amount: o.amount,
        currency: o.currency,
        name: o.name,
        description: o.description,
        prefill: o.prefill,
        theme: { color: "#C8160F" },
        handler: (r: RazorpayResult) => confirm(r, data.booking_id),
        modal: { ondismiss: () => setStep("form") },
      });
      rzp.on("payment.failed", () => { setMsg("The payment didn't go through. You haven't been charged."); setStep("error"); });
      rzp.open();
    } catch (err) {
      setMsg((err as Error).message); setStep("error");
    }
  }

  return (
    <dialog
      ref={dialog}
      className="sheet"
      onClose={onClose}
      aria-labelledby="sheet-title"
      // A modal <dialog> ignores taps on its backdrop. Those taps land on the dialog itself (it has no
      // padding, so taps on the sheet hit its children), so close when the dialog is the target.
      onClick={(e) => { if (e.target === e.currentTarget) dialog.current?.close(); }}
    >
      <div className={poster ? "sheet-head hasimg" : "sheet-head"} style={poster ? { backgroundImage: `linear-gradient(180deg, rgba(8,7,7,.35), rgba(8,7,7,.88)), url("${poster}")`, backgroundPosition: cardFocus(w) } : { background: gradient(w.choreographer_name) }}>
        <button type="button" className="sheet-x" onClick={() => dialog.current?.close()} aria-label="Close">×</button>
        <h2 id="sheet-title">{artistNames(w)}</h2>
        {w.song && <p>♪ {w.song}</p>}
        <p>{d.date} {d.month} · {d.weekday} · {fmtRange(w.starts_at, w.duration_minutes)} · {w.studio.name}</p>
      </div>
      <div className="sheet-body">
        {step === "form" && !meLoaded && <p className="fine center">One moment…</p>}
        {step === "form" && meLoaded && me?.role === "studio" && (
          <div className="sheet-form">
            <p>Studio accounts can&apos;t book. Use a dancer account.</p>
            <div><button type="button" className="btn ghost" onClick={() => dialog.current?.close()}>Close</button></div>
          </div>
        )}
        {step === "form" && meLoaded && me?.role !== "studio" && (
          <form ref={form} onSubmit={start} className="sheet-form" key={me ? "me" : "guest"}>
            <div className="two">
              <label className="field">Name<input name="name" required autoComplete="name" pattern={NAME_RE} title="Letters only, please (no numbers)" maxLength={80} defaultValue={me?.full_name ?? ""} /></label>
              <label className="field">Age<input name="age" type="number" required min="5" max="100" inputMode="numeric" defaultValue={me?.age ?? ""} /></label>
            </div>
            <label className="field">Phone<input name="phone" type="tel" required inputMode="tel" autoComplete="tel" pattern="[0-9+ ]{10,15}" placeholder="10-digit mobile" defaultValue={me?.phone ?? ""} /></label>
            <label className="field">Email<input name="email" type="email" required autoComplete="email" pattern={EMAIL_RE} title="Enter a full email, like name@gmail.com" defaultValue={me?.email ?? ""} /></label>
            {price > 0 && (
              <dl className="paysum">
                <div><dt>{priced.tier ? `Workshop (${priced.tier.label})` : "Workshop"}</dt><dd>{fmtINR(priced.price)}</dd></div>
                {applied && (
                  <div className="disc"><dt>Code <b>{applied.code}</b> <button type="button" className="xbtn" onClick={removeCode} aria-label={`Remove code ${applied.code}`}>×</button></dt><dd>−{fmtINR(applied.coupon_discount_inr)}</dd></div>
                )}
                {fee > 0 && <div><dt>Convenience fee</dt><dd>{fmtINR(fee)}</dd></div>}
                <div className="tot"><dt>Total</dt><dd>{fmtINR(total)}</dd></div>
              </dl>
            )}
            {price > 0 && !applied && (codeOpen ? (
              <div className="codebox">
                <label className="field">Code
                  <input value={codeInput} onChange={(e) => { setCodeInput(e.target.value.toUpperCase()); setCodeErr(""); }} autoCapitalize="characters" autoComplete="off" maxLength={20}
                    onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); applyCode(); } }} aria-invalid={!!codeErr} aria-describedby="code-err" />
                </label>
                <button type="button" className="btn ghost" onClick={applyCode} disabled={applying || !codeInput.trim()}>{applying ? "Checking…" : "Apply"}</button>
                {codeErr && <p id="code-err" className="err" role="alert">{codeErr}</p>}
              </div>
            ) : (
              <button type="button" className="linkbtn" onClick={() => setCodeOpen(true)}>Have a code?</button>
            ))}
            <PolicyText studio={w.studio.name} text={policyText(w.studio)} />
            <label className="agree">
              <input type="checkbox" name="accept_policy" required checked={agreed} onChange={(e) => setAgreed(e.target.checked)} />
              <span>I agree to {w.studio.name}&apos;s refund policy and cueD&apos;s <a href="/terms" target="_blank" rel="noopener">terms</a>.</span>
            </label>
            <button className="btn big" type="submit" disabled={!agreed} title={agreed ? undefined : "Tick the box above to continue"}>Secure your spot · {fmtINR(price > 0 ? total : priced.price)}</button>
            <p className="fine">{price > 0 ? "UPI, cards, netbanking. " : ""}Your details go only to {w.studio.name}.{" "}
              {me ? null : <><a href={`/login?next=${encodeURIComponent(typeof window === "undefined" ? "/" : `${window.location.pathname}?book=${w.id}`)}`}>Sign in</a> to save it to your profile.</>}
            </p>
          </form>
        )}
        {step === "working" && <p className="fine center">One moment…</p>}
        {step === "test-pay" && (
          <div className="sheet-form">
            <h3 className="formhead">Confirm your spot</h3>
            <p className="testnote">Nothing is charged now. Pay at the studio.</p>
            <button className="btn big" type="button" onClick={() => confirm()}>Confirm booking</button>
          </div>
        )}
        {step === "done" && (
          <div className="done">
            <div className="tick" aria-hidden="true">✓</div>
            <h3>You&apos;re in{name ? `, ${name.split(" ")[0]}` : ""}!</h3>
            <p>{booking?.mode === "preview" ? "Sample: nothing was booked." : "See you on the floor."}</p>
            {(ticket || booking?.mode === "preview") && (() => {
              const code = ticket ?? SAMPLE_TICKET_CODE;
              return (
                <a className="miniticket" href={`/t/${code}`} target="_blank" rel="noopener noreferrer">
                  {/* eslint-disable-next-line @next/next/no-img-element -- small QR served by our own route */}
                  <img src={`/t/${code}/qr.png`} alt={`QR code for ticket ${code}`} width={132} height={132} />
                  <span><b className="mono-code">{code}</b><small>{ticket ? "Also sent to your email." : "Sample ticket."}</small><u>View ticket ↗</u></span>
                </a>
              );
            })()}
            <button className="btn ghost" type="button" onClick={() => dialog.current?.close()}>Done</button>
          </div>
        )}
        {step === "error" && (
          <div className="sheet-form">
            <p className="err">{msg}</p>
            <button className="btn ghost" type="button" onClick={() => setStep("form")}>Try again</button>
          </div>
        )}
      </div>
    </dialog>
  );
}
