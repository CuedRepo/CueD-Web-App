"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

/** Main nav links; highlights the page you're on. */
/** Each link: [href, label, class?, accessible name? (when the label is not plain text)]. */
export function NavLinks({ links }: { links: [string, React.ReactNode, string?, string?][] }) {
  const path = usePathname();
  const on = (href: string) => (href === "/" ? path === "/" : path === href || path.startsWith(href + "/"));
  return <>{links.map(([href, label, cls, name]) => <Link key={href} href={href} className={cls} aria-label={name} title={name} aria-current={on(href) ? "page" : undefined}>{label}</Link>)}</>;
}
