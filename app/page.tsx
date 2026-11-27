import { getStudios, getUpcomingWorkshops } from "@/lib/data";
import { WorkshopBrowser } from "@/components/WorkshopBrowser";

export const revalidate = 60;

export default async function Home() {
  const [workshops, studios] = await Promise.all([getUpcomingWorkshops(), getStudios()]);
  return <WorkshopBrowser workshops={workshops} studios={studios} />;
}
