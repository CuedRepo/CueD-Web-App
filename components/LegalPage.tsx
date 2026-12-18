import Link from "next/link";
import type { LegalDoc } from "@/lib/legal";

/** Privacy, terms, refunds and contact share this layout: title, last-updated line, numbered sections. */
export function LegalPage({ doc }: { doc: LegalDoc }) {
  return (
    <main className="wrap legal">
      <h1>{doc.title}</h1>
      <p className="legal-updated">Last updated {doc.updated}</p>
      {doc.intro.map((p, i) => <p key={`i${i}`}>{p}</p>)}
      {doc.sections.map((s) => (
        <section key={s.heading}>
          <h2>{s.heading}</h2>
          {s.body.map((p, i) => (typeof p === "string" ? <p key={i}>{p}</p> : (
            <ul key={i}>{p.map((li) => <li key={li}>{li}</li>)}</ul>
          )))}
        </section>
      ))}
      <nav className="legal-links" aria-label="Policies">
        <Link href="/privacy">Privacy</Link><Link href="/terms">Terms</Link><Link href="/refunds">Refunds</Link><Link href="/contact">Contact</Link>
      </nav>
    </main>
  );
}
