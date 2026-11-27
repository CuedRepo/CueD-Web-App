import { notFound } from "next/navigation";
import { getStudio, getUpcomingWorkshops } from "@/lib/data";
import { WorkshopBrowser } from "@/components/WorkshopBrowser";

export const revalidate = 60;

export default async function StudioPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const studio = await getStudio(slug);
  if (!studio) notFound();
  const workshops = (await getUpcomingWorkshops()).filter((w) => w.studio.slug === slug);
  return (
    <>
      <h1 className="page">{studio.name}</h1>
      <p className="tag">
        {studio.area ?? "Bengaluru"}
        {studio.instagram && <> · <a href={`https://instagram.com/${studio.instagram}`} target="_blank" rel="noopener noreferrer">@{studio.instagram}</a></>}
        {studio.website && <> · <a href={studio.website} target="_blank" rel="noopener noreferrer">Website ↗</a></>}
      </p>
      <WorkshopBrowser workshops={workshops} studios={[studio]} lockStudio={slug} />
    </>
  );
}
