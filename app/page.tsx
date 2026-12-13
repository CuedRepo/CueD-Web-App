import { redirect } from "next/navigation";
import { getStudios, getUpcomingWorkshops } from "@/lib/data";
import { getViewer } from "@/lib/supabase";
import { WorkshopBrowser } from "@/components/WorkshopBrowser";
import { IntroSplash } from "@/components/IntroSplash";
import { DancerJourney } from "@/components/DancerJourney";
import { HeroArt, MoveBand } from "@/components/BrandArt";
import { AlertSignup } from "@/components/AlertSignup";
import { whatsappChannelUrl } from "@/lib/alerts-server";

export const revalidate = 60;

export default async function Home() {
  // Studios get their own dashboard instead of every studio's listings.
  const { profile } = await getViewer();
  if (profile?.role === "studio" && profile.studio_id) redirect("/dashboard");
  const [workshops, studios] = await Promise.all([getUpcomingWorkshops(), getStudios()]);
  return (
    <>
      <IntroSplash />
      <WorkshopBrowser workshops={workshops} studios={studios} art={<HeroArt />} />
      <div className="wrap"><AlertSignup source="home" whatsapp={whatsappChannelUrl()} /></div>
      <MoveBand />
      <DancerJourney />
    </>
  );
}
