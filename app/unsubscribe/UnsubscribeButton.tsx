"use client";

import Link from "next/link";
import { useActionState } from "react";
import { unsubscribeAlerts } from "@/app/alert-actions";
import { PendingButton } from "@/components/PendingButton";

export function UnsubscribeButton({ token, email }: { token: string; email: string }) {
  const [state, action] = useActionState(unsubscribeAlerts, { done: false });
  if (state.done) {
    return <p role="status">Done. <b>{email}</b> won&apos;t get any more workshop alerts. Changed your mind? Sign up again any time on the <Link href="/">home page</Link>.</p>;
  }
  return (
    <form action={action} style={{ display: "grid", gap: 12 }}>
      <input type="hidden" name="t" value={token} />
      <p style={{ margin: 0 }}>Stop new-workshop emails to <b>{email}</b>?</p>
      <div className="row"><PendingButton className="btn" pendingText="Unsubscribing…">Unsubscribe</PendingButton><Link className="btn ghost" href="/">Keep them coming</Link></div>
      {state.failed && <p className="err" role="alert">Couldn&apos;t do that just now. Please try again.</p>}
    </form>
  );
}
