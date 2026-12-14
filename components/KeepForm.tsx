"use client";

import { useState, useTransition } from "react";
import { unstable_rethrow, useRouter } from "next/navigation";
import { FormPending } from "@/components/PendingButton";

/** { error }: show it in the form. { go }: saved, open this page next (a separate page load, see below). */
export type FormResult = { error: string } | { go: string } | void | undefined;

/**
 * A form that keeps what was typed when saving fails. The server action returns { error } to show the message inside
 * the form (no page reload, nothing cleared), or redirects on success as before (the redirect is passed on to Next). It is called from onSubmit rather
 * than the form's action prop, because React clears a form's fields after an action prop finishes, error or not.
 *
 * An action may return { go: url } instead of redirecting: the save then answers as soon as it's stored and the next
 * page loads on its own. With redirect() Next renders the next page inside the save request, so a slow or failing
 * next page (the big /admin page) made a save that had worked look like it hadn't.
 */
export function KeepForm({ action, children, errorClassName = "err", ...form }: {
  action: (formData: FormData) => Promise<FormResult>;
  children: React.ReactNode;
  errorClassName?: string;
} & Omit<React.FormHTMLAttributes<HTMLFormElement>, "action" | "onSubmit" | "children">) {
  const [err, setErr] = useState("");
  const [pending, start] = useTransition();
  const router = useRouter();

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
          else if (r && "go" in r) router.push(r.go);
        } catch (e) {
          // A save that ends in redirect() rejects with Next's redirect signal (Next 15): hand it back so Next's
          // redirect boundary navigates. Swallowing it showed "Couldn't save" after a save that had worked.
          unstable_rethrow(e);
          // We can't tell whether the server stored it, so don't invite a second save (it could add a duplicate).
          setErr(typeof navigator !== "undefined" && !navigator.onLine
            ? "You're offline, so this wasn't sent. Connect and try again."
            : "Couldn't confirm this was saved. Open the list in a new tab to check before trying again.");
        }
      });
    }}>
      <FormPending.Provider value={pending}>{children}</FormPending.Provider>
      {err && <p className={errorClassName} role="alert">{err}</p>}
    </form>
  );
}
