import Link from "next/link";
import { requireArtistPage } from "@/lib/artist-auth";
import { fmtDay, fmtRange, istDay } from "@/lib/format";
import { CopyButton } from "@/components/CopyButton";

export const dynamic = "force-dynamic";
export const metadata = { title: "Artist · cueD" };

type Row = { id: string; song: string | null; title: string; starts_at: string; duration_minutes: number; capacity: number | null; seats_filled: number; studio: { name: string; slug: string } | null };

/** Artist Overview: their cueD ID and their upcoming workshops on cueD (any studio). Part E adds seats, earnings and attendees. */
export default async function ArtistOverview({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const sp = await searchParams;
  const { artist, db } = await requireArtistPage();
  const { data } = await db.from("workshops")
    .select("id, song, title, starts_at, duration_minutes, capacity, seats_filled, studio:studios(name, slug)")
    .eq("choreographer_id", artist.id).eq("status", "approved").gte("starts_at", new Date(Date.now() - 6 * 3600_000).toISOString())
    .order("starts_at").limit(50);
  const upcoming = (data ?? []) as unknown as Row[];
  return (
    <>
      {sp.welcome && <p className="ok" role="status" style={{ marginTop: 16 }}>Welcome to cueD, {artist.name.split(" ")[0]}! Your artist account is live.</p>}
      <div className="panel idcard" style={{ marginTop: 20 }}>
        <div>
          <p className="fine">Your cueD artist ID</p>
          <p className="idcode">{artist.code}</p>
          <p className="fine">Studios can find you by this ID when they add your workshops.</p>
        </div>
        <CopyButton text={artist.code} label="Copy ID" />
      </div>

      <div className="sechead" style={{ marginTop: 24 }}><h2>Your upcoming workshops</h2><span>{upcoming.length}</span></div>
      {upcoming.length ? (
        <div className="tablewrap" style={{ marginTop: 0 }}>
          <table>
            <thead><tr><th>When</th><th>Workshop</th><th>Studio</th><th>Seats</th></tr></thead>
            <tbody>
              {upcoming.map((w) => (
                <tr key={w.id}>
                  <td>{fmtDay(istDay(w.starts_at))}<span className="sub">{fmtRange(w.starts_at, w.duration_minutes)}</span></td>
                  <td><b>{w.song || w.title}</b></td>
                  <td>{w.studio ? <Link href={`/studios/${w.studio.slug}`}>{w.studio.name}</Link> : "–"}</td>
                  <td>{w.capacity ? `${w.seats_filled}/${w.capacity}` : w.seats_filled}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : <p className="fine">No upcoming workshops yet. When a studio lists a workshop with you, it shows up here.</p>}
    </>
  );
}
