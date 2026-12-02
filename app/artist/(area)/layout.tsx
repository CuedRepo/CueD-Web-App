import { requireArtistPage } from "@/lib/artist-auth";
import { ARTIST_TABS } from "@/lib/artist-guard";
import { gradient, initials } from "@/lib/styles";
import { DashTabs } from "@/components/DashTabs";

export const dynamic = "force-dynamic";

/** Shared frame for the artist area (/artist, /artist/profile): approved artists only. */
export default async function ArtistLayout({ children }: { children: React.ReactNode }) {
  const { artist } = await requireArtistPage();
  return (
    <>
      <section className="stage"><div className="wrap hero small"><h1>Artist <span>dashboard</span></h1></div></section>
      <main className="wrap">
        <div className="dashhead">
          <h1>
            {artist.photo_url
              // eslint-disable-next-line @next/next/no-img-element
              ? <img className="avatar" src={artist.photo_url} alt="" width={44} height={44} style={{ width: 44, height: 44 }} />
              : <span className="mono" style={{ background: gradient(artist.name) }}>{initials(artist.name)}</span>}
            {artist.name}
          </h1>
          <span className="artistcode" aria-label={`Your cueD artist ID: ${artist.code}`}>cueD ID <b>{artist.code}</b></span>
        </div>
        <DashTabs tabs={ARTIST_TABS} label="Artist sections" />
        {children}
      </main>
    </>
  );
}
