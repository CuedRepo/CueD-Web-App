import Link from "next/link";
import { getStudios } from "@/lib/data";
import { requireStudioPage } from "@/lib/dashboard";
import { gradient, initials } from "@/lib/styles";
import { DashTabs } from "@/components/DashTabs";
import { pendingRequestCount } from "@/lib/requests-server";
import { waitingEnrollmentCount } from "@/lib/regulars-server";

export const dynamic = "force-dynamic";

/** Shared frame for the studio dashboard tabs. Studio logins only; the site admin goes to /admin. */
export default async function DashboardLayout({ children }: { children: React.ReactNode }) {
  const { studioId, db } = await requireStudioPage();
  const [studios, waiting, joins] = await Promise.all([getStudios(), pendingRequestCount(db, studioId), waitingEnrollmentCount(db, studioId)]);
  const studio = studios.find((s) => s.id === studioId);
  const name = studio?.name ?? "Your studio";
  return (
    <>
      <section className="stage"><div className="wrap hero small"><h1>Your <span>dashboard</span></h1></div></section>
      <main className="wrap">
        <div className="dashhead">
          <h1><span className="mono" style={{ background: gradient(name) }}>{initials(name)}</span>{name}</h1>
          <div className="row">
            <Link className="btn" href="/submit">+ New workshop</Link>
            <form action="/auth/signout" method="post"><button className="btn ghost" type="submit">Sign out</button></form>
          </div>
        </div>
        <DashTabs badges={{ "/dashboard/requests": waiting, "/dashboard/regulars": joins }} />
        {children}
      </main>
    </>
  );
}
