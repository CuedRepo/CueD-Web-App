import { redirect } from "next/navigation";
import { getViewer } from "@/lib/supabase";
import { getStudios, getUpcomingWorkshops } from "@/lib/data";
import { StudioFinder } from "@/components/StudioFinder";

export const revalidate = 60;
export const metadata = { title: "Studios · cueD" };

/** Every studio in our database, with how many upcoming workshops each has. Search and "near me" run in the browser. */
export default async function StudiosPage() {
  // Studio logins don't browse other studios; their own public page is under "My page".
  const { profile } = await getViewer();
  if (profile?.role === "studio" && profile.studio_id) redirect("/dashboard");
  const [studios, workshops] = await Promise.all([getStudios(), getUpcomingWorkshops()]);
  const upcoming = new Map<string, number>();
  for (const w of workshops) upcoming.set(w.studio.slug, (upcoming.get(w.studio.slug) ?? 0) + 1);
  return <StudioFinder studios={studios.map((s) => ({ ...s, upcoming: upcoming.get(s.slug) ?? 0 }))} />;
}
