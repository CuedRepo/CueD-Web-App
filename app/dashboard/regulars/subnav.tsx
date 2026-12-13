import Link from "next/link";

/** Classes | Join requests, under the Regulars tab. */
export function RegularsSubnav({ on, waiting }: { on: "classes" | "requests"; waiting: number }) {
  return (
    <nav className="seg small" aria-label="Regulars" style={{ maxWidth: 360, marginTop: 20 }}>
      <Link href="/dashboard/regulars" aria-selected={on === "classes"} aria-current={on === "classes" ? "page" : undefined}>Classes</Link>
      <Link href="/dashboard/regulars/requests" aria-selected={on === "requests"} aria-current={on === "requests" ? "page" : undefined}>
        Join requests{waiting > 0 && <span className="tabbadge" aria-label={`, ${waiting} waiting`}>{waiting}</span>}
      </Link>
    </nav>
  );
}
