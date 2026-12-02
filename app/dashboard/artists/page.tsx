import Link from "next/link";
import { requireStudioPage } from "@/lib/dashboard";
import { browseArtists } from "@/lib/artist-dashboard-server";
import { cleanWhatsapp } from "@/lib/studio-profile";
import { gradient, initials } from "@/lib/styles";

export const dynamic = "force-dynamic";
export const metadata = { title: "Artists · Dashboard · cueD" };

/** Artists tab: every artist on cueD (approved first, then ones studios listed), with ways to reach them. */
export default async function ArtistsTab({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const sp = await searchParams;
  const { studioId, db } = await requireStudioPage();
  const q = (sp.q ?? "").trim().slice(0, 80);
  const list = await browseArtists(db, studioId, q);
  return (
    <>
      <div className="sechead" style={{ marginTop: 20 }} id="artists"><h2>Artists</h2><span>{list.length}{list.length >= 300 ? "+" : ""}</span></div>
      <p className="fine">Every artist on cueD. Reach them on WhatsApp or Instagram, or create a workshop with them.</p>
      <form method="get" action="/dashboard/artists" className="row" role="search" style={{ margin: "12px 0" }}>
        <label className="field" style={{ flex: "1 1 220px" }}>Search artists<input name="q" defaultValue={q} placeholder="Name, @handle or cueD ID" autoCapitalize="none" autoCorrect="off" spellCheck={false} /></label>
        <button className="btn ghost" type="submit">Search</button>
        {q && <Link className="btn ghost" href="/dashboard/artists">Clear</Link>}
      </form>
      {list.length === 0 && <p className="fine">{q ? "No artist matches that." : "No artists on cueD yet."}</p>}
      <div className="artistgrid">
        {list.map((a) => {
          const wa = cleanWhatsapp(a.whatsapp ?? a.phone);
          return (
            <article key={a.id} className="panel artistcard">
              <div className="who">
                {a.photo_url
                  // eslint-disable-next-line @next/next/no-img-element
                  ? <img className="apick-av" src={a.photo_url} alt="" width={36} height={36} loading="lazy" />
                  : <span className="apick-av" style={{ background: gradient(a.name) }} aria-hidden="true">{initials(a.name)}</span>}
                <span className="apick-who"><b>{a.name}</b><small>{a.instagram ? `@${a.instagram} · ` : ""}<span className="apick-code">{a.code}</span></small></span>
              </div>
              <p className="fine" style={{ margin: 0 }}>
                {a.status === "listed" && <span className="pill off" style={{ marginRight: 6 }}>Not on cueD yet</span>}
                {a.workshops} workshop{a.workshops === 1 ? "" : "s"} on cueD{a.atThisStudio ? ` · ${a.atThisStudio} with you` : ""}
              </p>
              <div className="row">
                {wa && <a className="btn ghost sm" href={`https://wa.me/${wa}?text=${encodeURIComponent(`Hi ${a.name.split(" ")[0]}, found you on cueD.`)}`} target="_blank" rel="noopener noreferrer">WhatsApp</a>}
                {a.instagram && <a className="btn ghost sm" href={`https://www.instagram.com/${a.instagram}/`} target="_blank" rel="noopener noreferrer">Instagram</a>}
                <Link className="btn sm" href={`/dashboard/artists/${a.code}`}>View profile</Link>
              </div>
            </article>
          );
        })}
      </div>
    </>
  );
}
