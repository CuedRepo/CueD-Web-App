"use client";

import { useActionState } from "react";
import { subscribeToAlerts, type AlertState } from "@/app/alert-actions";
import { PendingButton } from "./PendingButton";

const MSG: Record<AlertState["status"], string> = {
  idle: "",
  subscribed: "Almost there. Tap the link in the email we just sent to confirm.",
  already: "You're already on the list. We've got you.",
  invalid: "That email doesn't look right. Mind checking it?",
  error: "Couldn't sign you up just now. Please try again in a bit.",
};

/**
 * "Get notified when new workshops drop": an email box, no login. `source` records where people sign up
 * ("home" or "studio:<slug>"). `whatsapp` is the WhatsApp Channel link, shown only when it's set.
 */
export function AlertSignup({ source, whatsapp, studio }: { source: string; whatsapp?: string | null; studio?: string }) {
  const [state, action] = useActionState(subscribeToAlerts, { status: "idle" } as AlertState);
  const done = state.status === "subscribed" || state.status === "already";
  return (
    <section className="sect alerts" aria-labelledby={`alerts-h-${source}`}>
      <div className="alertbox">
        <div className="alertcopy">
          <span className="alertkick">Workshop alerts</span>
          <h2 id={`alerts-h-${source}`}>Never miss a drop.</h2>
          <p>
            {studio ? `Get notified when ${studio} and other Bengaluru studios add new workshops.` : "Get notified when new workshops drop across Bengaluru."}
            {" "}One email a day, only when there&apos;s something new. No login, no spam.
          </p>
        </div>
        {done ? (
          <p className="alertdone" role="status">✦ {MSG[state.status]}</p>
        ) : (
          <form action={action} className="alertform">
            <input type="hidden" name="source" value={source} />
            <input className="hp" type="text" name="website" tabIndex={-1} autoComplete="off" aria-hidden="true" />
            <label className="sr-only" htmlFor={`alerts-e-${source}`}>Your email</label>
            <input id={`alerts-e-${source}`} type="email" name="email" required maxLength={254} key={state.email ?? ""} defaultValue={state.email} placeholder="you@email.com" autoComplete="email" inputMode="email" />
            <PendingButton className="btn" pendingText="Adding you…">Notify me</PendingButton>
            {state.status !== "idle" && <p className="alerterr" role="alert">{MSG[state.status]}</p>}
          </form>
        )}
        {whatsapp && (
          <a className="alertwa" href={whatsapp} target="_blank" rel="noopener noreferrer">Rather get it on WhatsApp? Follow our channel ↗</a>
        )}
      </div>
    </section>
  );
}
