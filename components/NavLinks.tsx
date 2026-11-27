"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

/** Main nav links; highlights the page you're on. */
export function NavLinks({ links }: { links: [string, string, string?][] }) {
  const path = usePathname();
  const on = (href: string) => (href === "/" ? path === "/" : path === href || path.startsWith(href + "/"));
  return <>{links.map(([href, label, cls]) => <Link key={href} href={href} className={cls} aria-current={on(href) ? "page" : undefined}>{label}</Link>)}</>;
}
