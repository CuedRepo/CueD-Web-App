import { notFound, redirect } from "next/navigation";
import { getViewer } from "@/lib/supabase";
import { getStudio, getUpcomingWorkshops } from "@/lib/data";
import { WorkshopBrowser } from "@/components/WorkshopBrowser";
import { StudioMap } from "@/components/StudioMap";
import { directions } from "@/lib/maps";
import { policyText } from "@/lib/policy";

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
  const [studio, { profile }] = await Promise.all([getStudio(slug), getViewer()]);
  if (!studio) notFound();
  // A studio login sees only its own public page, not other studios'.
  if (profile?.role === "studio" && profile.studio_id && profile.studio_id !== studio.id) redirect("/dashboard");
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
      top={
        <>
          {studio.lat != null && <section className="sect"><StudioMap studios={[studio]} height={260} /></section>}
          <section className="sect">
            <details className="panel policysect">
              <summary>Refund policy</summary>
              <div className="policy"><p>{policyText(studio)}</p></div>
            </details>
          </section>
        </>
      }
      hero={
        <>
          <h1>{studio.name}</h1>
          {links.length > 0 && <p className="meta-line">{links.map((l, i) => <span key={i}>{i > 0 && " · "}{l}</span>)}</p>}
        </>
      }
    />
  );
}
