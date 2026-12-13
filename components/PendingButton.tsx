"use client";

import { createContext, useContext } from "react";
import { useFormStatus } from "react-dom";

/** Set by KeepForm, whose forms are sent from onSubmit, where useFormStatus can't see them. */
export const FormPending = createContext(false);

/** A submit button that shows "Saving…" and can't be pressed twice while its form is being sent. */
export function PendingButton({ children, className = "btn", pendingText = "Saving…", disabled = false }: { children: React.ReactNode; className?: string; pendingText?: string; disabled?: boolean }) {
  const { pending: sending } = useFormStatus();
  const keeping = useContext(FormPending);
  const pending = sending || keeping;
  return (
    <button className={className} type="submit" disabled={pending || disabled} aria-busy={pending}>
      {pending ? pendingText : children}
    </button>
  );
}
