import Link from "next/link";
import { redirect } from "next/navigation";
import { getViewer } from "@/lib/supabase";
import { getStudios, getUpcomingWorkshops } from "@/lib/data";
import { gradient, initials } from "@/lib/styles";
import { StudioMap } from "@/components/StudioMap";
import { directions } from "@/lib/maps";
import { ChatIcon } from "@/components/Icons";
import { whatsappUrl } from "@/lib/studio-profile";

export const revalidate = 60;
export const metadata = { title: "Studios · cueD" };

export default async function StudiosPage() {
  // Studio logins don't browse other studios; their own public page is under "My page".
  const { profile } = await getViewer();
  if (profile?.role === "studio" && profile.studio_id) redirect("/dashboard");
  const [studios, workshops] = await Promise.all([getStudios(), getUpcomingWorkshops()]);
  return (
    <>
      <section className="stage"><div className="wrap hero small"><h1>Studios <span>near you</span></h1></div></section>
      <main className="wrap">
        <div className="mapwrap">
          <StudioMap studios={studios} height={480} />
          <div className="slist">
            {studios.map((s) => {
              const n = workshops.filter((w) => w.studio.slug === s.slug).length;
              const wa = whatsappUrl(s);
              return (
                <div className="scard" key={s.slug}>
                  <span className="mono" style={{ background: gradient(s.name) }}>{initials(s.name)}</span>
                  <span>
                    <Link href={`/studios/${s.slug}`} style={{ color: "inherit" }}><b>{s.name}</b></Link>
                    <span>{s.area ?? "Location coming soon"}{s.google_rating ? ` · ★ ${Number(s.google_rating).toFixed(1)}` : ""} · {n} upcoming</span>
                    <small className="row">
                      <a href={directions(s)} target="_blank" rel="noopener noreferrer">Directions ↗</a>
                      {wa && <a href={wa} target="_blank" rel="noopener noreferrer" className="walink" aria-label={`WhatsApp ${s.name}`}><ChatIcon size={15} /> WhatsApp</a>}
                    </small>
                  </span>
                </div>
              );
            })}
          </div>
        </div>
      </main>
    </>
  );
}
