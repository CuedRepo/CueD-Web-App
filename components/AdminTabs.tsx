"use client";

import { useEffect } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ADMIN_TABS, ANCHOR_TAB, type AdminTab } from "@/lib/admin-tabs";

/** The admin page's tab bar (same look as the studio dashboard's). Badges show counts waiting on the admin. */
export function AdminTabs({ on, badges = {} }: { on: AdminTab; badges?: Partial<Record<AdminTab, number>> }) {
  const router = useRouter();
  // An old one-page link such as /admin#artists (emails, bookmarks): open that section's tab, keeping the ?flags.
  useEffect(() => {
    const tab = ANCHOR_TAB[window.location.hash];
    const q = new URLSearchParams(window.location.search);
    if (tab && !q.has("tab") && tab !== on) {
      q.set("tab", tab);
      router.replace(`/admin?${q}${window.location.hash}`);
    }
  }, [on, router]);
  return (
    <nav className="dashtabs" aria-label="Admin sections">
      <div role="tablist">
        {ADMIN_TABS.map(([id, label]) => {
          const n = badges[id] ?? 0;
          return (
            <Link key={id} href={id === "overview" ? "/admin" : `/admin?tab=${id}`} role="tab" aria-selected={on === id} aria-current={on === id ? "page" : undefined}>
              {label}{n > 0 && <span className="tabbadge" aria-label={`, ${n} waiting`}>{n}</span>}
            </Link>
          );
        })}
      </div>
    </nav>
  );
}
