import Link from "next/link";
import { getStudios, getUpcomingWorkshops } from "@/lib/data";
import { gradient, initials } from "@/lib/styles";

export const revalidate = 60;
export const metadata = { title: "Studios · Dancers WKND" };

export default async function StudiosPage() {
  const [studios, workshops] = await Promise.all([getStudios(), getUpcomingWorkshops()]);
  return (
    <>
      <section className="stage"><div className="wrap hero small"><h1>Studios</h1></div></section>
      <main className="wrap">
        <div className="sgrid">
          {studios.map((s) => {
            const n = workshops.filter((w) => w.studio.slug === s.slug).length;
            return (
              <Link className="scard" key={s.slug} href={`/studios/${s.slug}`}>
                <span className="mono" style={{ background: gradient(s.name) }}>{initials(s.name)}</span>
                <span><b>{s.name}</b><span>{s.area ? `${s.area} · ` : ""}{n} upcoming</span></span>
              </Link>
            );
          })}
        </div>
      </main>
    </>
  );
}
