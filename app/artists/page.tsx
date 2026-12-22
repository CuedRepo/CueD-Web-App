import Link from "next/link";
import { getAllArtists } from "@/lib/data";
import { gradient, initials } from "@/lib/styles";

export const revalidate = 60;

export const metadata = {
  title: "Artists · cueD",
  description: "Every choreographer teaching dance workshops in Bengaluru. See their choreos and upcoming classes, and follow them.",
  alternates: { canonical: "/artists" },
};

/** Every artist: those teaching soon first (soonest first), then everyone else A to Z, each linking to their page. */
export default async function ArtistsPage() {
  const artists = await getAllArtists();
  const teaching = artists.filter((a) => a.count > 0).length;
  return (
    <>
      <section className="stage"><div className="wrap hero small"><h1>The <span>artists</span></h1><p className="meta-line">{teaching ? `${teaching} teaching soon, listed first, then every artist on cueD.` : "Every artist on cueD."} Tap one for their choreos and classes, and follow them to hear first.</p></div></section>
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
                  <small>{a.count ? `${a.next} · ${a.studio}${a.count > 1 ? ` · ${a.count} classes` : ""}` : a.studio || "No class right now"}</small>
                </Link>
              </li>
            ))}
          </ul>
        ) : <p className="fine">No upcoming workshops right now. Check back soon.</p>}
      </main>
    </>
  );
}
