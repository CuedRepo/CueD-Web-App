import { notFound } from "next/navigation";
import { getStudio, getUpcomingWorkshops } from "@/lib/data";
import { WorkshopBrowser } from "@/components/WorkshopBrowser";
import { StudioMap } from "@/components/StudioMap";
import { directions } from "@/lib/maps";

export const revalidate = 60;

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }) {
  const studio = await getStudio((await params).slug);
  if (!studio) return { title: "Studio not found · cueD" };
  return {
    title: `${studio.name} · cueD`,
    description: `Dance workshops at ${studio.name}${studio.area ? `, ${studio.area}` : ""}, Bengaluru. See who's teaching, the songs, and how full each class is.`,
  };
}

export default async function StudioPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const studio = await getStudio(slug);
  if (!studio) notFound();
  const workshops = (await getUpcomingWorkshops()).filter((w) => w.studio.slug === slug);
  const links = [
    studio.address ?? studio.area,
    <a key="dir" href={directions(studio)} target="_blank" rel="noopener noreferrer">Directions ↗</a>,
    studio.instagram && <a key="ig" href={`https://instagram.com/${studio.instagram}`} target="_blank" rel="noopener noreferrer">@{studio.instagram}</a>,
    studio.website && <a key="web" href={studio.website} target="_blank" rel="noopener noreferrer">Website ↗</a>,
  ].filter(Boolean);
  return (
    <WorkshopBrowser
      workshops={workshops}
      studios={[studio]}
      lockStudio={slug}
      top={studio.lat != null ? <section className="sect"><StudioMap studios={[studio]} height={260} /></section> : null}
      hero={
        <>
          <h1>{studio.name}</h1>
          {links.length > 0 && <p className="meta-line">{links.map((l, i) => <span key={i}>{i > 0 && " · "}{l}</span>)}</p>}
        </>
      }
    />
  );
}
