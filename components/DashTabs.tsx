"use client";

import { useEffect } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";

const TABS: [string, string][] = [
  ["/dashboard", "Overview"],
  ["/dashboard/workshops", "Workshops"],
  ["/dashboard/regulars", "Regulars"],
  ["/dashboard/registrations", "Registrations"],
  ["/dashboard/check-in", "Check-in"],
  ["/dashboard/coupons", "Coupons"],
  ["/dashboard/halls", "Halls"],
  ["/dashboard/requests", "Requests"],
  ["/dashboard/artists", "Artists"],
];

/** The dashboard's tab bar (studio by default; `tabs` for the artist area). Each tab is its own page. */
export function DashTabs({ tabs = TABS, label = "Dashboard sections", badges = {} }: { tabs?: [string, string][]; label?: string; badges?: Record<string, number> } = {}) {
  const path = usePathname();
  return (
    <nav className="dashtabs" aria-label={label}>
      <div role="tablist">
        {tabs.map(([href, label]) => {
          const on = path === href || ((href === "/dashboard/artists" || href === "/dashboard/regulars") && path.startsWith(href + "/"));
          const n = badges[href] ?? 0;
          return (
            <Link key={href} href={href} role="tab" aria-selected={on} aria-current={on ? "page" : undefined}>
              {label}{n > 0 && <span className="tabbadge" aria-label={`, ${n} waiting`}>{n}</span>}
            </Link>
          );
        })}
      </div>
    </nav>
  );
}

// Old one-page dashboard anchors, e.g. bookmarks or emails with /dashboard?coupon=added#coupons.
const ANCHORS: Record<string, string> = { "#checkin": "/dashboard/check-in", "#workshops": "/dashboard/workshops", "#coupons": "/dashboard/coupons", "#registrations": "/dashboard/registrations" };

/** On Overview: sends an old /dashboard#section link to that section's tab, keeping the ?flags. */
export function LegacyAnchorRedirect() {
  const router = useRouter();
  useEffect(() => {
    const to = ANCHORS[window.location.hash];
    if (to) router.replace(`${to}${window.location.search}`);
  }, [router]);
  return null;
}
