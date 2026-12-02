import Link from "next/link";
import { notFound } from "next/navigation";
import { requireArtistPage } from "@/lib/artist-auth";
import { getArtistAttendees, getArtistWorkshops, getWorkshopRegistrations } from "@/lib/artist-dashboard-server";
import { FillGauge, RegistrationsChart } from "@/components/WorkshopCharts";
import { fmtDay, fmtINR, fmtRange, istDay } from "@/lib/format";
import { StatusPill } from "@/components/StatusPill";

export const dynamic = "force-dynamic";
export const metadata = { title: "Workshop · Artist · cueD" };

/** One of the artist's workshops: details and who's coming (names and check-in ticks only). */
export default async function ArtistWorkshop({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const { artist, db } = await requireArtistPage();
  const w = (await getArtistWorkshops(db, artist.id)).find((x) => x.id === id);
  if (!w) notFound();
  const [people, timeline] = await Promise.all([getArtistAttendees(db, w.id).then((p) => p ?? []), getWorkshopRegistrations(db, w)]);
  const inCount = people.filter((p) => p.checked_in).length;
  return (
    <>
      <p style={{ marginTop: 16 }}><Link href="/artist">← Overview</Link></p>
      <div className="panel awdetail">
        {w.poster_url && (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={w.poster_url} alt={`Poster: ${w.song || w.title}`} className="awposter" />
        )}
        <div>
          <h2 className="formhead" style={{ margin: 0 }}>{w.song || w.title}</h2>
          <p>{fmtDay(istDay(w.starts_at))} · {fmtRange(w.starts_at, w.duration_minutes)}<br />
            {w.studio ? <Link href={`/studios/${w.studio.slug}`}>{w.studio.name}</Link> : "–"}{w.hall ? ` · ${w.hall.name}` : ""}<br />
            {fmtINR(w.price_inr)} · {w.capacity ? `${w.seats_filled}/${w.capacity} seats filled` : `${w.seats_filled} seats filled`} · ♥ {w.interested} interested</p>
          <StatusPill w={w} />
        </div>
      </div>
      <div className="charts">
        <RegistrationsChart points={timeline} />
        <FillGauge filled={w.seats_filled} capacity={w.capacity} />
      </div>
      <div className="sechead" style={{ marginTop: 24 }}><h2>Who&apos;s coming</h2><span>{people.length} booked on cueD{inCount ? ` · ${inCount} checked in` : ""}</span></div>
      {people.length ? (
        <ul className="attendees">
          {people.map((p, i) => (
            <li key={i}><span>{p.name}</span>{p.checked_in ? <span className="pill live" aria-label="checked in">✓ In</span> : null}</li>
          ))}
        </ul>
      ) : <p className="fine">No cueD bookings yet.</p>}
      <p className="fine" style={{ marginTop: 10 }}>Names only. Dancers&apos; contact details stay with the studio.{w.seats_filled > people.length ? ` The studio filled ${w.seats_filled - people.length} more spot${w.seats_filled - people.length === 1 ? "" : "s"} outside cueD.` : ""}</p>
    </>
  );
}
