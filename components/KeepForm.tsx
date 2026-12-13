"use client";

import { useState, useTransition } from "react";
import { FormPending } from "@/components/PendingButton";

export type FormResult = { error: string } | void | undefined;

/**
 * A form that keeps what was typed when saving fails. The server action returns { error } to show the message inside
 * the form (no page reload, nothing cleared), or redirects on success as before. It is called from onSubmit rather
 * than the form's action prop, because React clears a form's fields after an action prop finishes, error or not.
 */
export function KeepForm({ action, children, className, style, errorClassName = "err" }: {
  action: (formData: FormData) => Promise<FormResult>;
  children: React.ReactNode;
  className?: string;
  style?: React.CSSProperties;
  errorClassName?: string;
}) {
  const [err, setErr] = useState("");
  const [pending, start] = useTransition();

  return (
    <form className={className} style={style} aria-busy={pending} onSubmit={(e) => {
      e.preventDefault();
      if (pending) return;
      const data = new FormData(e.currentTarget);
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
