"use client";

import Link from "next/link";
import { useActionState } from "react";
import { confirmAlerts } from "@/app/alert-actions";
import { PendingButton } from "@/components/PendingButton";

export function ConfirmButton({ token, email }: { token: string; email: string }) {
  const [state, action] = useActionState(confirmAlerts, { done: false });
  if (state.done) {
    return <p role="status">You&apos;re confirmed. <b>{email}</b> will hear about new workshops. <Link href="/">See what&apos;s on</Link></p>;
  }
  return (
    <form action={action} style={{ display: "grid", gap: 12 }}>
      <input type="hidden" name="t" value={token} />
      <p style={{ margin: 0 }}>Send cueD workshop emails to <b>{email}</b>?</p>
      <div className="row"><PendingButton className="btn" pendingText="Confirming…">Yes, confirm</PendingButton><Link className="btn ghost" href="/">Not me</Link></div>
      {state.failed && <p className="err" role="alert">Couldn&apos;t do that just now. Please try again.</p>}
    </form>
  );
}
