"use client";

import { useState } from "react";

/** Copies `text` to the clipboard and says so. */
export function CopyButton({ text, label = "Copy" }: { text: string; label?: string }) {
  const [done, setDone] = useState(false);
  return (
    <>
      <button type="button" className="btn ghost sm" onClick={async () => {
        try { await navigator.clipboard.writeText(text); setDone(true); setTimeout(() => setDone(false), 2000); } catch { setDone(false); }
      }}>{done ? "Copied" : label}</button>
      <span className="sr-only" role="status" aria-live="polite">{done ? `${text} copied` : ""}</span>
    </>
  );
}
