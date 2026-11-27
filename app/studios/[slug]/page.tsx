import { notFound } from "next/navigation";
import { getStudio, getUpcomingWorkshops } from "@/lib/data";
import { WorkshopBrowser } from "@/components/WorkshopBrowser";

export const revalidate = 60;

export default async function StudioPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const studio = await getStudio(slug);
  if (!studio) notFound();
  const workshops = (await getUpcomingWorkshops()).filter((w) => w.studio.slug === slug);
  const links = [
    studio.area,
    studio.instagram && <a key="ig" href={`https://instagram.com/${studio.instagram}`} target="_blank" rel="noopener noreferrer">@{studio.instagram}</a>,
    studio.website && <a key="web" href={studio.website} target="_blank" rel="noopener noreferrer">Website ↗</a>,
  ].filter(Boolean);
  return (
    <WorkshopBrowser
      workshops={workshops}
      studios={[studio]}
      lockStudio={slug}
      hero={
        <>
          <h1>{studio.name}</h1>
          {links.length > 0 && <p className="meta-line">{links.map((l, i) => <span key={i}>{i > 0 && " · "}{l}</span>)}</p>}
        </>
      }
    />
  );
}
