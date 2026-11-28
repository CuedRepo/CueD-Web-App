"use client";

import { useEffect, useState } from "react";

type Mode = "light" | "dark";

/** Flips between light and dark; remembers the choice per browser. Defaults to the system setting. */
export function ThemeToggle() {
  const [mode, setMode] = useState<Mode | null>(null);
  useEffect(() => {
    const set = document.documentElement.dataset.theme as Mode | undefined;
    setMode(set ?? (matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light"));
  }, []);
  const flip = () => {
    const next: Mode = mode === "dark" ? "light" : "dark";
    document.documentElement.dataset.theme = next;
    try { localStorage.setItem("theme", next); } catch {}
    setMode(next);
  };
  return (
    <button type="button" className="themebtn" onClick={flip} aria-label={mode === "dark" ? "Switch to light mode" : "Switch to dark mode"} title="Light / dark">
      {mode === "dark" ? (
        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" aria-hidden="true"><circle cx="12" cy="12" r="4.2" /><path d="M12 2.5v2M12 19.5v2M2.5 12h2M19.5 12h2M5.2 5.2l1.4 1.4M17.4 17.4l1.4 1.4M5.2 18.8l1.4-1.4M17.4 6.6l1.4-1.4" /></svg>
      ) : (
        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" aria-hidden="true"><path d="M20 14.5A8 8 0 0 1 9.5 4a8 8 0 1 0 10.5 10.5Z" /></svg>
      )}
    </button>
  );
}
