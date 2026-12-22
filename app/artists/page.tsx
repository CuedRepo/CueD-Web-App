import Link from "next/link";
import { getArtistSections } from "@/lib/data";
import type { ArtistChip } from "@/lib/artist-pages";
import { gradient, initials } from "@/lib/styles";

export const revalidate = 60;

export const metadata = {
  title: "Artists · cueD",
  description: "Choreographers teaching dance workshops in Bengaluru. See their choreos and upcoming classes, and follow them to hear first.",
  alternates: { canonical: "/artists" },
};

function Face({ a }: { a: ArtistChip }) {
  return a.photo
    // eslint-disable-next-line @next/next/no-img-element
    ? <img src={a.photo} alt="" loading="lazy" />
    : <span className="noface" style={{ background: gradient(a.name) }} aria-hidden="true">{initials(a.name)}</span>;
}

/** Artists teaching soon (soonest first, with their next class), then the other artists listed on cueD, A to Z. */
export default async function ArtistsPage() {
  const { teaching, listed } = await getArtistSections();
  return (
    <>
      <section className="stage"><div className="wrap hero small"><h1>The <span>artists</span></h1><p className="meta-line">Tap an artist for their choreos and classes. Follow them to hear first when they add one.</p></div></section>
      <main className="wrap artistsidx">
        <section className="sect" aria-labelledby="soon-h">
          <h2 id="soon-h">Teaching soon <small>{teaching.length}</small></h2>
          {teaching.length ? (
            <ul className="artistgrid big">
              {teaching.map((a) => (
                <li key={a.slug}>
                  <Link href={`/artists/${a.slug}`} className="artistcard">
                    <Face a={a} />
                    <b>{a.name}</b>
                    <small>{a.next} · {a.studio}{a.count > 1 ? ` · ${a.count} classes` : ""}</small>
                  </Link>
                </li>
              ))}
            </ul>
          ) : <p className="fine">No upcoming workshops right now. Check back soon.</p>}
        </section>
        {listed.length > 0 && (
          <section className="sect" aria-labelledby="more-h">
            <h2 id="more-h">More artists on cueD <small>{listed.length}</small></h2>
            <p className="fine">No class on the calendar right now. Follow one to hear the moment they add a workshop.</p>
            <ul className="artistgrid">
              {listed.map((a) => (
                <li key={a.slug}>
                  <Link href={`/artists/${a.slug}`} className="artistcard">
                    <Face a={a} />
                    <b>{a.name}</b>
                  </Link>
                </li>
              ))}
            </ul>
          </section>
        )}
      </main>
    </>
  );
}
