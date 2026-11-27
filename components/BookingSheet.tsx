"use client";

import { useEffect, useRef, useState } from "react";
import type { Workshop } from "@/lib/types";
import { dayParts, fmtINR, fmtRange } from "@/lib/format";
import { gradient } from "@/lib/styles";
import { convenienceFee } from "@/lib/fees";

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

export function BookingSheet({ w, onClose }: { w: Workshop; onClose: () => void }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [step, setStep] = useState<Step>("form");
  const [msg, setMsg] = useState("");
  const [booking, setBooking] = useState<StartResponse | null>(null);
  const [name, setName] = useState("");
  const d = dayParts(w.starts_at);
  const fee = convenienceFee(w.price_inr);
  const total = (w.price_inr ?? 0) + fee;

  const [me, setMe] = useState<{ full_name?: string; phone?: string; email?: string; age?: number } | null>(null);
  useEffect(() => {
    dialog.current?.showModal();
    // Signed-in dancers get their saved details filled in; guests just type them.
    fetch("/api/v1/me").then((r) => (r.ok ? r.json() : null)).then((j) => j?.data && setMe(j.data)).catch(() => {});
  }, []);

  async function confirm(extra: Partial<RazorpayResult> = {}, bookingId = booking?.booking_id) {
    setStep("working");
    const res = await fetch(`/api/v1/bookings/${bookingId}/confirm`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(extra) });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) { setMsg(data.error?.message ?? "Something glitched. Try again?"); setStep("error"); return; }
    setStep("done");
  }

  async function start(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const fd = new FormData(e.currentTarget);
    setName(String(fd.get("name") ?? ""));
    setStep("working");
    if (w.is_sample) { setBooking({ mode: "preview" }); setStep("done"); return; }
    const res = await fetch("/api/v1/bookings", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ workshop_id: w.id, name: fd.get("name"), phone: fd.get("phone"), email: fd.get("email"), age: Number(fd.get("age")) }),
    });
    const data = (await res.json().catch(() => ({}))) as StartResponse;
    if (!res.ok || data.error) { setMsg(data.error?.message ?? "Something glitched. Try again?"); setStep("error"); return; }
    setBooking(data);
    if (data.mode === "preview") { setStep("done"); return; }
    if (data.mode === "free") { await confirm({}, data.booking_id); return; }
    if (data.mode === "test") { setStep("test-pay"); return; }
    if (data.mode === "cashfree") {
      try {
        await loadScript("https://sdk.cashfree.com/js/v3/cashfree.js", () => !!window.Cashfree);
        const cf = window.Cashfree!({ mode: data.cashfree!.environment });
        const result = await cf.checkout({ paymentSessionId: data.cashfree!.payment_session_id, redirectTarget: "_modal" });
        if (result.error) { setMsg(result.error.message ?? "Payment didn't go through. Chill, you haven't been charged."); setStep("error"); return; }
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
        theme: { color: "#FF4D2E" },
        handler: (r: RazorpayResult) => confirm(r, data.booking_id),
        modal: { ondismiss: () => setStep("form") },
      });
      rzp.on("payment.failed", () => { setMsg("Payment didn't go through. Chill, you haven't been charged."); setStep("error"); });
      rzp.open();
    } catch (err) {
      setMsg((err as Error).message); setStep("error");
    }
  }

  return (
    <dialog ref={dialog} className="sheet" onClose={onClose} aria-labelledby="sheet-title">
      <div className="sheet-head" style={{ background: gradient(w.style) }}>
        <button type="button" className="sheet-x" onClick={() => dialog.current?.close()} aria-label="Close">×</button>
        <span className="stylelbl">{w.style}</span>
        <h2 id="sheet-title">{w.choreographer_name}</h2>
        <p>{d.weekday} {d.date} {d.month} · {fmtRange(w.starts_at, w.duration_minutes)} · {w.studio.name}</p>
      </div>
      <div className="sheet-body">
        {step === "form" && (
          <form onSubmit={start} className="sheet-form" key={me ? "me" : "guest"}>
            <div className="two">
              <label className="field">Name<input name="name" required autoComplete="name" defaultValue={me?.full_name ?? ""} /></label>
              <label className="field">Age<input name="age" type="number" required min="5" max="100" inputMode="numeric" defaultValue={me?.age ?? ""} /></label>
            </div>
            <label className="field">Phone<input name="phone" type="tel" required inputMode="tel" autoComplete="tel" pattern="[0-9+ ]{10,15}" placeholder="10-digit mobile" defaultValue={me?.phone ?? ""} /></label>
            <label className="field">Email<input name="email" type="email" required autoComplete="email" defaultValue={me?.email ?? ""} /></label>
            {fee > 0 && (
              <dl className="paysum">
                <div><dt>Workshop price</dt><dd>{fmtINR(w.price_inr)}</dd></div>
                <div><dt>Convenience fee (covers payment charges)</dt><dd>{fmtINR(fee)}</dd></div>
                <div className="tot"><dt>Total you pay</dt><dd>{fmtINR(total)}</dd></div>
              </dl>
            )}
            <button className="btn big" type="submit">Secure my spot · Pay {fmtINR(fee > 0 ? total : w.price_inr)}</button>
            <p className="fine">UPI, cards or netbanking. Your details only go to {w.studio.name}, no spam, pinky promise.{" "}
              {me ? "Booking as you, main character." : <>Booking as a guest · <a href={`/login?next=${encodeURIComponent(typeof window === "undefined" ? "/" : window.location.pathname)}`}>log in</a> to save it to your profile.</>}
            </p>
          </form>
        )}
        {step === "working" && <p className="fine center">Hold up, cooking…</p>}
        {step === "test-pay" && (
          <div className="sheet-form">
            <p className="testnote">Test mode: payments aren&apos;t on for this studio yet, so no money is taken. Zero rupees, fr.</p>
            <button className="btn big" type="button" onClick={() => confirm()}>Finish test booking</button>
          </div>
        )}
        {step === "done" && (
          <div className="done">
            <div className="tick" aria-hidden="true">✓</div>
            <h3>You&apos;re in{name ? `, ${name.split(" ")[0]}` : ""}! Slay 💅</h3>
            <p>{booking?.mode === "preview" ? "Sample listing, so nothing was booked or charged. Just vibes." : `${w.studio.name} has your booking. See you on the floor, it's gonna eat.`}</p>
            <button className="btn ghost" type="button" onClick={() => dialog.current?.close()}>Bet</button>
          </div>
        )}
        {step === "error" && (
          <div className="sheet-form">
            <p className="err">{msg}</p>
            <button className="btn ghost" type="button" onClick={() => setStep("form")}>Run it back</button>
          </div>
        )}
      </div>
    </dialog>
  );
}
