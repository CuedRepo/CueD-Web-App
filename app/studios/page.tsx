import Link from "next/link";
import { getStudios, getUpcomingWorkshops } from "@/lib/data";

export const revalidate = 60;
export const metadata = { title: "Studios · Dancers WKND" };

export default async function StudiosPage() {
  const [studios, workshops] = await Promise.all([getStudios(), getUpcomingWorkshops()]);
  return (
    <>
      <h1 className="page">Studios</h1>
      <p className="tag">Bengaluru studios that list their workshops here.</p>
      <div className="grid" style={{ paddingBottom: 60 }}>
        {studios.map((s) => {
          const n = workshops.filter((w) => w.studio.slug === s.slug).length;
          return (
            <div className="panel" key={s.slug}>
              <h3>{s.name}</h3>
              <p>{s.area ?? "Area not added yet"} · {n} upcoming</p>
              {s.description && <p>{s.description}</p>}
              <Link className="btn" href={`/studios/${s.slug}`}>See workshops</Link>
            </div>
          );
        })}
      </div>
    </>
  );
}
