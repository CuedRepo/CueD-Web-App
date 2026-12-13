import { redirect } from "next/navigation";
import { getViewer } from "@/lib/supabase";
import { getPublicRegulars } from "@/lib/regulars-public";
import { RegularsBrowser, type BrowserStudio } from "@/components/RegularsBrowser";

export const revalidate = 60;
export const metadata = {
  title: "Regular dance classes in Bengaluru · cueD",
  description: "Weekly dance batches at studios across Bengaluru: hip-hop, Bollywood, contemporary and more. Try a class, then join.",
};

/** Studios that run weekly classes, as name-only cards with filters. Details and joining are on each studio's page. */
export default async function RegularsPage() {
  // Studio logins don't browse other studios (same rule as /studios).
  const { profile } = await getViewer();
  if (profile?.role === "studio" && profile.studio_id) redirect("/dashboard/regulars");
  const list = await getPublicRegulars();
  const studios: BrowserStudio[] = list.map(({ studio, classes }) => ({
    slug: studio.slug, name: studio.name, area: studio.area,
    classes: classes.map((c) => ({ style: c.style, age_group: c.age_group, teacher: c.teacher?.name ?? null, slots: c.slots.map((s) => ({ weekday: s.weekday, starts: s.starts })) })),
  }));
  return <RegularsBrowser studios={studios} />;
}
