import Link from "next/link";
import { notFound } from "next/navigation";
import { cache } from "react";
import { findArtist, getArtistBio, getArtistWorkshops } from "@/lib/data";
import { artistFacts, choreos, cleanSlug } from "@/lib/artist-pages";
import { listedForDancers } from "@/lib/booking-status";
import { instagramProfileUrl } from "@/lib/instagram";
import { gradient, initials } from "@/lib/styles";
import { followerCount } from "@/lib/alerts-server";
import { WorkshopCard } from "@/components/WorkshopCard";
import { ChoreoGrid } from "@/components/ChoreoGrid";
import { FollowArtist } from "@/components/FollowArtist";

export const revalidate = 60;

const load = cache(async (raw: string) => {
  const slug = cleanSlug(raw);
  if (!slug) return null;
  const workshops = await getArtistWorkshops(slug);
  // No workshops in the last year: still a page when they're in the directory or the photo library.
  const known = artistFacts(workshops, slug) ?? (await findArtist(slug).then((a) => (a ? { name: a.name, instagram: null, photo: a.photo, studios: a.studio ? [a.studio] : [] } : null)));
  return known ? { slug, facts: known, workshops } : null;
});

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }) {
  const a = await load((await params).slug);
  if (!a) return { title: "Artist not found · cueD" };
  const where = a.facts.studios.slice(0, 3).join(", ");
  return {
    title: `${a.facts.name} · dance workshops · cueD`,
    description: `${a.facts.name}'s dance workshops in Bengaluru${where ? ` at ${where}` : ""}: upcoming classes, choreo videos, and how full each class is. Follow to hear about new ones first.`,
    alternates: { canonical: `/artists/${a.slug}` },
  };
}

/** One artist: their face, upcoming workshops at every studio, choreo videos and a Follow box. */
export default async function ArtistPage({ params }: { params: Promise<{ slug: string }> }) {
  const a = await load((await params).slug);
  if (!a) notFound();
  const { slug, facts, workshops } = a;
  const now = Date.now();
  const upcoming = listedForDancers(workshops, now);
  const past = workshops.filter((w) => !upcoming.includes(w)).reverse();
  // Choreos not already on an upcoming card (each card has its own Watch), so the page doesn't repeat itself.
  const onCards = new Set(upcoming.map((w) => w.video_url).filter(Boolean));
  const videos = choreos(workshops.filter((w) => !onCards.has(w.video_url)));
  const [followers, bio] = await Promise.all([followerCount(facts.name).catch(() => 0), getArtistBio(facts.name).catch(() => null)]);
  return (
    <>
      <section className="stage">
        <div className="wrap hero small artisthero">
          {facts.photo
            // eslint-disable-next-line @next/next/no-img-element
            ? <img className="artistface" src={facts.photo} alt="" width={120} height={150} />
            : <span className="artistface" style={{ background: gradient(facts.name) }} aria-hidden="true">{initials(facts.name)}</span>}
          <div>
            <h1>{facts.name}</h1>
            {bio && <p className="artistbio">{bio}</p>}
            <p className="meta-line">
              <span>{upcoming.length ? `${upcoming.length} upcoming workshop${upcoming.length === 1 ? "" : "s"}` : "No upcoming workshops right now"}</span>
              {facts.studios.length > 0 && <span>{facts.studios.slice(0, 4).join(" · ")}</span>}
              {facts.instagram && <a href={instagramProfileUrl(facts.instagram)} target="_blank" rel="noopener noreferrer">@{facts.instagram} ↗</a>}
              {followers > 0 && <span>{followers} follower{followers === 1 ? "" : "s"}</span>}
            </p>
            <div className="actions"><a className="btn" href="#follow">Follow</a></div>
          </div>
        </div>
      </section>
      <main className="wrap artistpage">
        <section className="sect" aria-labelledby="up-h">
          <h2 id="up-h">Upcoming workshops</h2>
          {upcoming.length
            ? <div className={upcoming.length > 1 ? "cards carousel" : "cards"}>{upcoming.map((w) => <WorkshopCard key={w.id} w={w} />)}</div>
            : <p className="fine">Nothing on the calendar yet. Follow below and you&apos;ll hear the moment {facts.name} adds a class.</p>}
        </section>
        <section className="sect"><FollowArtist slug={slug} name={facts.name} /></section>
        {videos.length > 0 && (
          <section className="sect" aria-labelledby="ch-h">
            <h2 id="ch-h">More choreos</h2>
            <ChoreoGrid items={videos} artist={facts.name} />
          </section>
        )}
        {past.length > 0 && (
          <section className="sect" aria-labelledby="past-h">
            <h2 id="past-h">Taught on cueD before</h2>
            <ul className="pastlist">
              {past.slice(0, 12).map((w) => (
                <li key={w.id}>{w.song ?? w.title}<span>{w.studio.name} · {new Date(w.starts_at).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric", timeZone: "Asia/Kolkata" })}</span></li>
              ))}
            </ul>
          </section>
        )}
        <p className="sharedw-more"><Link className="btn ghost" href="/artists">All artists</Link><Link className="btn ghost" href="/">All workshops</Link></p>
      </main>
    </>
  );
}
