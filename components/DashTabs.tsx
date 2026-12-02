"use client";

import { useEffect } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";

const TABS: [string, string][] = [
  ["/dashboard", "Overview"],
  ["/dashboard/workshops", "Workshops"],
  ["/dashboard/registrations", "Registrations"],
  ["/dashboard/check-in", "Check-in"],
  ["/dashboard/coupons", "Coupons"],
  ["/dashboard/halls", "Halls"],
];

/** The dashboard's tab bar. Each tab is its own page, so it only loads its own data. */
export function DashTabs() {
  const path = usePathname();
  return (
    <nav className="dashtabs" aria-label="Dashboard sections">
      <div role="tablist">
        {TABS.map(([href, label]) => {
          const on = path === href;
          return <Link key={href} href={href} role="tab" aria-selected={on} aria-current={on ? "page" : undefined}>{label}</Link>;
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
