import Link from "next/link";
import { notFound } from "next/navigation";
import { requireStudioPage } from "@/lib/dashboard";
import { getArtistProfileForStudio } from "@/lib/artist-dashboard-server";
import { cleanWhatsapp } from "@/lib/studio-profile";
import { parseVideo } from "@/lib/video";
import { fmtDay, istDay } from "@/lib/format";
import { gradient, initials } from "@/lib/styles";
import { CopyButton } from "@/components/CopyButton";

export const dynamic = "force-dynamic";
export const metadata = { title: "Artist profile · Dashboard · cueD" };

/** An artist's profile for studios: bio, experience, showreel, contacts and recent workshops on cueD. */
export default async function ArtistProfileForStudio({ params }: { params: Promise<{ code: string }> }) {
  const { code } = await params;
  const { db } = await requireStudioPage();
  const p = await getArtistProfileForStudio(db, code);
  if (!p) notFound();
  const { artist: a, contacts: c, recent } = p;
  const wa = cleanWhatsapp(c?.whatsapp ?? c?.phone);
  const reel = c?.showreel_url ? parseVideo(c.showreel_url, null) : null;
  // The showreel plays when tapped, not on its own.
  const embed = reel?.embed?.replace("autoplay=1", "autoplay=0");
  return (
    <>
      <p style={{ marginTop: 16 }}><Link href="/dashboard/artists">← Artists</Link></p>
      <section className="panel" style={{ display: "grid", gap: 14 }}>
        <div className="profilehead">
          {a.photo_url
            // eslint-disable-next-line @next/next/no-img-element
            ? <img className="avatar" src={a.photo_url} alt="" width={72} height={72} />
            : <span className="mono" style={{ background: gradient(a.name), width: 72, height: 72, borderRadius: "50%", display: "grid", placeItems: "center", fontSize: 24 }} aria-hidden="true">{initials(a.name)}</span>}
          <div>
            <h2 className="formhead" style={{ margin: 0 }}>{a.name}</h2>
            <p className="fine" style={{ margin: "4px 0 0" }}>{a.instagram ? `@${a.instagram} · ` : ""}cueD ID <b className="apick-code">{a.code}</b> <CopyButton text={a.code} label="Copy" /></p>
            {a.status === "listed" && <p className="fine" style={{ margin: "4px 0 0" }}><span className="pill off">Not on cueD yet</span> Added by a studio; hasn&apos;t signed up.</p>}
          </div>
        </div>
        <div className="row">
          <Link className="btn" href={`/submit?artist=${a.code}`}>Create a workshop with them</Link>
          {wa && <a className="btn ghost" href={`https://wa.me/${wa}?text=${encodeURIComponent(`Hi ${a.name.split(" ")[0]}, found you on cueD.`)}`} target="_blank" rel="noopener noreferrer">WhatsApp</a>}
          {c?.phone && <a className="btn ghost" href={`tel:${c.phone}`}>Call {c.phone}</a>}
          {a.instagram && <a className="btn ghost" href={`https://www.instagram.com/${a.instagram}/`} target="_blank" rel="noopener noreferrer">Instagram</a>}
        </div>
        {c?.bio && <div><h3 className="formhead">About</h3><p style={{ whiteSpace: "pre-line", margin: 0 }}>{c.bio}</p></div>}
        {c?.experience && <div><h3 className="formhead">Experience</h3><p style={{ whiteSpace: "pre-line", margin: 0 }}>{c.experience}</p></div>}
        {embed && (
          <div>
            <h3 className="formhead">Showreel</h3>
            <iframe className={reel?.vertical ? "reel" : "reel wide"} src={embed} title={`${a.name}'s showreel`} loading="lazy"
              allow="encrypted-media; picture-in-picture; fullscreen" allowFullScreen referrerPolicy="strict-origin-when-cross-origin" />
          </div>
        )}
        {!c?.bio && !c?.experience && !embed && <p className="fine">{a.name.split(" ")[0]} hasn&apos;t added a bio or showreel yet.</p>}
      </section>
      <div className="sechead" style={{ marginTop: 24 }}><h2>Recent workshops on cueD</h2><span>{recent.length}</span></div>
      {recent.length ? (
        <div className="tablewrap" style={{ marginTop: 0 }}>
          <table>
            <thead><tr><th>Date</th><th>Song</th><th>Studio</th><th>Seats filled</th></tr></thead>
            <tbody>
              {recent.map((w) => (
                <tr key={w.id}>
                  <td>{fmtDay(istDay(w.starts_at))}</td>
                  <td>{w.song || w.title}</td>
                  <td>{w.studio ? <Link href={`/studios/${w.studio.slug}`}>{w.studio.name}</Link> : "–"}</td>
                  <td>{w.capacity ? `${w.seats_filled}/${w.capacity}` : w.seats_filled}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : <p className="fine">No workshops on cueD yet.</p>}
    </>
  );
}
