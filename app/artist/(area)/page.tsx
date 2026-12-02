import Link from "next/link";
import { requireArtistPage } from "@/lib/artist-auth";
import { getArtistOverview } from "@/lib/artist-dashboard-server";
import type { ArtistWorkshop } from "@/lib/artist-dashboard";
import { fmtDay, fmtINR, fmtRange, istDay } from "@/lib/format";
import { gradient, initials } from "@/lib/styles";
import { CopyButton } from "@/components/CopyButton";
import { StatusPill } from "@/components/StatusPill";
import { FillChart } from "@/components/FillChart";
import { RevenueChart } from "@/components/RevenueChart";
import { ArtistEarnings, EarningsSplit } from "@/components/EarningsSplit";
import { TopSongs } from "@/components/TopSongs";

export const dynamic = "force-dynamic";
export const metadata = { title: "Artist · cueD" };

function WorkshopRow({ w }: { w: ArtistWorkshop }) {
  return (
    <tr>
      <td>
        <Link href={`/artist/workshops/${w.id}`} className="awrow">
          {w.poster_url
            // eslint-disable-next-line @next/next/no-img-element
            ? <img className="apick-av" src={w.poster_url} alt="" width={36} height={36} loading="lazy" style={{ borderRadius: 8 }} />
            : <span className="apick-av" style={{ background: gradient(w.choreographer_name), borderRadius: 8 }} aria-hidden="true">{initials(w.song || w.title)}</span>}
          <span><b>{w.song || w.title}</b><span className="sub">{fmtDay(istDay(w.starts_at))} · {fmtRange(w.starts_at, w.duration_minutes)}</span></span>
        </Link>
      </td>
      <td>{w.studio?.name ?? "–"}{w.hall && <span className="sub">{w.hall.name}</span>}</td>
      <td>{w.capacity ? `${w.seats_filled}/${w.capacity}` : w.seats_filled}<span className="sub">♥ {w.interested}</span></td>
      <td><StatusPill w={w} /></td>
    </tr>
  );
}

/** Artist Overview: the numbers, the estimated share, and every workshop linked to them (any studio). */
export default async function ArtistOverview({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const sp = await searchParams;
  const { artist, db } = await requireArtistPage();
  const { workshops, counts, estimate, charts } = await getArtistOverview(db, artist.id);
  const now = Date.now();
  const ended = (w: ArtistWorkshop) => Date.parse(w.starts_at) + w.duration_minutes * 60_000 <= now;
  const upcoming = workshops.filter((w) => !ended(w));
  const past = workshops.filter(ended).reverse();
  const table = (list: ArtistWorkshop[]) => (
    <div className="tablewrap" style={{ marginTop: 0 }}>
      <table>
        <thead><tr><th>Workshop</th><th>Studio</th><th>Seats</th><th></th></tr></thead>
        <tbody>{list.map((w) => <WorkshopRow key={w.id} w={w} />)}</tbody>
      </table>
    </div>
  );
  return (
    <>
      {sp.welcome && <p className="ok" role="status" style={{ marginTop: 16 }}>Welcome to cueD, {artist.name.split(" ")[0]}! Your artist account is live.</p>}
      <div className="tiles" style={{ marginTop: 20 }}>
        <div className="tile"><b>{counts.upcoming}</b><span>upcoming workshops</span></div>
        <div className="tile"><b>{counts.seatsFilled}{counts.seatsTotal ? `/${counts.seatsTotal}` : ""}</b><span>seats filled</span></div>
        <div className="tile"><b>♥ {counts.interested}</b><span>interested</span></div>
        <div className="tile"><b>{counts.pendingRequests}</b><span><Link href="/artist/requests">requests waiting</Link></span></div>
        <div className="tile"><b>{fmtINR(estimate.artistInr) === "Free" ? "₹0" : fmtINR(estimate.artistInr)}</b><span>your share (estimated, settled by the studio)</span></div>
      </div>
      <p className="fine" style={{ marginTop: 8 }}>Your share is each workshop&apos;s split of its takings (70% unless the studio set another), from cueD bookings and spots the studio filled itself. The studio pays you; cueD doesn&apos;t.</p>

      <div className="charts">
        <FillChart rows={charts.upcoming} empty="No upcoming workshops yet. When a studio lists one with you, you'll see it fill here." />
        <RevenueChart weeks={charts.weekly} title={`Your share · last ${charts.weekly.length} weeks`} unit="booking"
          empty="No cueD bookings in the last 12 weeks yet. Your estimated share of each week's bookings shows here." />
        <EarningsSplit artistInr={estimate.artistInr} studioInr={estimate.totalInr - estimate.artistInr}
          artistPercent={estimate.totalInr ? Math.round((estimate.artistInr / estimate.totalInr) * 100) : 70}
          onlineInr={estimate.onlineInr} atStudioInr={estimate.atStudioInr} offlineInr={estimate.offlineInr} offlineSpots={estimate.offlineSpots}
          labels={{ artist: "You", studio: "Studios" }} title="Your share vs the studios' (estimated)" note="all your workshops so far"
          empty="No takings yet. Once dancers book your workshops, your share shows here." />
        <ArtistEarnings rows={charts.byStudio} title="Your share by studio (estimated)" noun={["studio", "studios"]}
          empty="No takings yet. Once you've run workshops at a few studios, you can compare them here." />
        <FillChart rows={charts.turnout} title="Turnout · past workshops" empty="No past workshops yet. Each one's turnout shows here so you can compare them." />
        <TopSongs songs={charts.topSongs} />
      </div>

      <div className="panel idcard" style={{ marginTop: 16 }}>
        <div>
          <p className="fine">Your cueD artist ID</p>
          <p className="idcode">{artist.code}</p>
          <p className="fine">Studios can find you by this ID when they add your workshops.</p>
        </div>
        <CopyButton text={artist.code} label="Copy ID" />
      </div>

      <div className="sechead" style={{ marginTop: 24 }}><h2>Upcoming workshops</h2><span>{upcoming.length}</span></div>
      {upcoming.length ? table(upcoming) : <p className="fine">No upcoming workshops yet. When a studio lists one with you, it shows up here. Or find a free hall on <Link href="/artist/venues">Venues</Link>.</p>}
      {past.length > 0 && (
        <>
          <div className="sechead" style={{ marginTop: 24 }}><h2>Past workshops</h2><span>{past.length}</span></div>
          {table(past)}
        </>
      )}
    </>
  );
}
