import Link from "next/link";
import { getUpcomingWorkshops } from "@/lib/data";
import { artistRow } from "@/lib/artist-pages";
import { gradient, initials } from "@/lib/styles";

export const revalidate = 60;

export const metadata = {
  title: "Artists · cueD",
  description: "Every choreographer teaching a dance workshop in Bengaluru, soonest first. See their choreos and upcoming classes, and follow them.",
  alternates: { canonical: "/artists" },
};

/** Everyone teaching an upcoming workshop, soonest first, each linking to their page. */
export default async function ArtistsPage() {
  const artists = artistRow(await getUpcomingWorkshops(), Date.now(), 500);
  return (
    <>
      <section className="stage"><div className="wrap hero small"><h1>The <span>artists</span></h1><p className="meta-line">Who&apos;s teaching in Bengaluru, soonest first. Tap an artist for their choreos and classes, and follow them to hear first.</p></div></section>
      <main className="wrap">
        {artists.length ? (
          <ul className="artistgrid">
            {artists.map((a) => (
              <li key={a.slug}>
                <Link href={`/artists/${a.slug}`} className="artistcard">
                  {a.photo
                    // eslint-disable-next-line @next/next/no-img-element
                    ? <img src={a.photo} alt="" loading="lazy" />
                    : <span className="noface" style={{ background: gradient(a.name) }} aria-hidden="true">{initials(a.name)}</span>}
                  <b>{a.name}</b>
                  <small>{a.next} · {a.studio}{a.count > 1 ? ` · ${a.count} classes` : ""}</small>
                </Link>
              </li>
            ))}
          </ul>
        ) : <p className="fine">No upcoming workshops right now. Check back soon.</p>}
      </main>
    </>
  );
}
