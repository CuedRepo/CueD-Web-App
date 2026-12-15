import { cache } from "react";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { WorkshopCard } from "@/components/WorkshopCard";
import { artistNames } from "@/lib/collab";
import { getWorkshopCard } from "@/lib/data";
import { shareDetails, shareImagePath, sharePath, shareTitle } from "@/lib/share";

// The live setting is https://getcued.in, which redirects to www. Some chat apps don't follow a redirect for the preview
// picture, so its address goes straight to www.
const SITE = (process.env.NEXT_PUBLIC_SITE_URL ?? "https://www.getcued.in").replace("://getcued.in", "://www.getcued.in");
const load = cache(getWorkshopCard);

export async function generateMetadata({ params }: { params: Promise<{ id: string }> }): Promise<Metadata> {
  const w = await load((await params).id);
  if (!w) return { title: "Workshop not found · cueD" };
  const title = shareTitle(w), description = shareDetails(w), url = sharePath(w.id);
  const image = { url: shareImagePath(w), width: 1200, height: 630, type: "image/jpeg", alt: `${title}. ${description}` };
  return {
    metadataBase: new URL(SITE),
    title: `${title} · cueD`,
    description,
    alternates: { canonical: url },
    openGraph: { type: "website", siteName: "cueD", locale: "en_IN", title, description, url, images: [image] },
    twitter: { card: "summary_large_image", title, description, images: [image] },
  };
}

/** A shared workshop: the card a friend was sent, ready to book, and the way to everything else on cueD. */
export default async function SharedWorkshopPage({ params }: { params: Promise<{ id: string }> }) {
  const w = await load((await params).id);
  if (!w) notFound();
  const over = w.booking_state === "over" || w.booking_state === "removed";
  return (
    <>
      {/* The site's header sits over this dark band, as on every page. */}
      <section className="stage"><div className="wrap hero small"><h1>Dance <span>workshop</span></h1></div></section>
      <main className="wrap sharedw">
        <h2 className="sr-only">{`${artistNames(w)} at ${w.studio.name}`}</h2>
        {over && <p className="fine" role="status">This class is over. See what&apos;s coming up below.</p>}
        <WorkshopCard w={w} />
        <div className="sharedw-more">
          <Link className="btn big" href="/">See all workshops</Link>
          <Link className="btn ghost big" href={`/studios/${w.studio.slug}`}>More at {w.studio.name}</Link>
        </div>
      </main>
    </>
  );
}
