import { getStudios, getUpcomingWorkshops } from "@/lib/data";
import { WorkshopBrowser } from "@/components/WorkshopBrowser";

export const revalidate = 60;

export default async function Home() {
  const [workshops, studios] = await Promise.all([getUpcomingWorkshops(), getStudios()]);
  const hasSamples = workshops.some((w) => w.is_sample);
  return (
    <>
      <p className="tag">Every dance workshop in Bengaluru on one page. Filter by date, style, studio or choreographer, then book on the studio&apos;s own registration page.</p>
      {hasSamples && (
        <div className="notice" role="note">
          Listings marked <b>Sample</b> are placeholders to show how the site works. They are not real events.
        </div>
      )}
      <WorkshopBrowser workshops={workshops} studios={studios} />
    </>
  );
}
