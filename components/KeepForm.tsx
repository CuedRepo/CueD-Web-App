"use client";

import { useState, useTransition } from "react";
import { FormPending } from "@/components/PendingButton";

export type FormResult = { error: string } | void | undefined;

/**
 * A form that keeps what was typed when saving fails. The server action returns { error } to show the message inside
 * the form (no page reload, nothing cleared), or redirects on success as before. It is called from onSubmit rather
 * than the form's action prop, because React clears a form's fields after an action prop finishes, error or not.
 */
export function KeepForm({ action, children, errorClassName = "err", ...form }: {
  action: (formData: FormData) => Promise<FormResult>;
  children: React.ReactNode;
  errorClassName?: string;
} & Omit<React.FormHTMLAttributes<HTMLFormElement>, "action" | "onSubmit" | "children">) {
  const [err, setErr] = useState("");
  const [pending, start] = useTransition();

  return (
    <form {...form} aria-busy={pending} onSubmit={(e) => {
      e.preventDefault();
      if (pending) return;
      // The submitter is included so a button's own name/value (e.g. "Pause" vs "Delete") is sent, as before.
      const data = new FormData(e.currentTarget, (e.nativeEvent as SubmitEvent).submitter);
      setErr("");
      start(async () => {
        try {
          const r = await action(data);
          if (r && "error" in r) setErr(r.error);
        } catch {
          setErr("Couldn't save. Check your connection and try again.");
        }
      });
    }}>
      <FormPending.Provider value={pending}>{children}</FormPending.Provider>
      {err && <p className={errorClassName} role="alert">{err}</p>}
    </form>
  );
}
