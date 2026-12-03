"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { REPLAY_EVENT, REPLAY_KEY } from "./IntroSplash";

/** The header logo: goes home and plays the cueD intro again every time it's tapped. */
export function LogoLink({ children }: { children: React.ReactNode }) {
  const path = usePathname();
  return (
    <Link href="/" className="logo" aria-label="cueD home" onClick={(e) => {
      if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button !== 0) return;
      if (path === "/") { window.dispatchEvent(new Event(REPLAY_EVENT)); return; }
      try { sessionStorage.setItem(REPLAY_KEY, "1"); } catch { /* private mode: no replay */ }
    }}>
      {children}
    </Link>
  );
}
