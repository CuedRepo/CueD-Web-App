import Link from "next/link";
import { Stunt } from "@/components/Stunt";

export const metadata = { title: "Page not found · cueD", robots: { index: false, follow: true } };

/** The site-wide 404: any unknown URL, and any page that calls notFound(). */
export default function NotFound() {
  return (
    <>
      <section className="stage aboutstage">
        <Stunt pose="freeze" className="herostunt" motion="bob" />
        <div className="wrap hero">
          <p className="meta-line" style={{ textTransform: "uppercase", letterSpacing: ".14em", fontSize: 12 }}>[404] Wrong cue</p>
          <h1>This page has <span>left the stage.</span></h1>
          <p className="meta-line" style={{ maxWidth: "52ch" }}>
            The link may be old, or the workshop has wrapped up. Plenty of new ones drop every week, so your main character moment is still out there.
          </p>
          <div className="row" style={{ marginTop: 6 }}>
            <Link className="btn" href="/#results">See this week&apos;s workshops</Link>
            <Link className="btn ghost" href="/" style={{ color: "var(--stage-ink)" }}>Back to home</Link>
          </div>
        </div>
      </section>
      <main className="wrap" style={{ padding: "34px 16px 48px" }}>
        <p className="fine">Looking for a studio instead? <Link href="/studios">Browse every studio</Link> or check out <Link href="/regulars">regular classes</Link>.</p>
      </main>
    </>
  );
}
