"use client";

import { useFormStatus } from "react-dom";

/** A submit button that shows "Saving…" and can't be pressed twice while its form is being sent. */
export function PendingButton({ children, className = "btn", pendingText = "Saving…", disabled = false }: { children: React.ReactNode; className?: string; pendingText?: string; disabled?: boolean }) {
  const { pending } = useFormStatus();
  return (
    <button className={className} type="submit" disabled={pending || disabled} aria-busy={pending}>
      {pending ? pendingText : children}
    </button>
  );
}
