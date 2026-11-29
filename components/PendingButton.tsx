"use client";

import { useFormStatus } from "react-dom";

/** A submit button that shows "Saving…" and can't be pressed twice while its form is being sent. */
export function PendingButton({ children, className = "btn", pendingText = "Saving…" }: { children: React.ReactNode; className?: string; pendingText?: string }) {
  const { pending } = useFormStatus();
  return (
    <button className={className} type="submit" disabled={pending} aria-busy={pending}>
      {pending ? pendingText : children}
    </button>
  );
}
