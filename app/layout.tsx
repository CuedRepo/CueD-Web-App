import Link from "next/link";
import type { Metadata } from "next";
import { Analytics } from "@vercel/analytics/next";
// Fonts are bundled from npm (self-hosted), so builds never depend on reaching Google Fonts.
import "@fontsource-variable/inter";
import { getSupabase, getViewer } from "@/lib/supabase";
import { ThemeToggle } from "@/components/ThemeToggle";
import { NavLinks } from "@/components/NavLinks";
import { Wordmark } from "@/components/Wordmark";
import { DancerOnD } from "@/components/DancerOnD";
import { LogoLink } from "@/components/LogoLink";
import { LinkVisit } from "@/components/LinkVisit";
import { gradient } from "@/lib/styles";
import { getStudioSlug } from "@/lib/data";
import "./globals.css";

const description = "Find your main character moment. Every dance workshop in Bengaluru, week by week: artists, songs, studios, and how full each class is.";

// Link previews (WhatsApp, Instagram, X): title, text and app/opengraph-image.tsx. Always the www host, because some
// chat apps don't follow the bare domain's redirect when they fetch the picture.
export const metadata: Metadata = {
  metadataBase: new URL((process.env.NEXT_PUBLIC_SITE_URL ?? "https://www.getcued.in").replace("://getcued.in", "://www.getcued.in")),
  title: "cueD · Bengaluru dance workshops",
  description,
  openGraph: { type: "website", siteName: "cueD", locale: "en_IN", title: "cueD · Every dance workshop in Bengaluru", description },
  twitter: { card: "summary_large_image", title: "cueD · Every dance workshop in Bengaluru", description },
};

/** The signed-in user's nav button: photo (or initial) and first name. */
function ProfileChip({ name, photo }: { name: string; photo: string | null }) {
  const first = name.trim().split(/\s+/)[0];
  return (
    <>
      {photo
        // eslint-disable-next-line @next/next/no-img-element
        ? <img className="navava" src={photo} alt="" width={26} height={26} referrerPolicy="no-referrer" />
        : <span className="navava" style={{ background: gradient(name) }} aria-hidden="true">{first.charAt(0).toUpperCase()}</span>}
      <span className="navname">{first}</span>
    </>
  );
}

export default async function RootLayout({ children }: { children: React.ReactNode }) {
  const { user, profile } = await getViewer();
  // Studio logins get their own pages in the nav instead of the public Workshops and Studios lists.
  const studioSlug = profile?.role === "studio" && profile.studio_id ? await getStudioSlug(profile.studio_id) : null;
  // Approved artists (part C) get an Artist link, where studios have Dashboard.
  const isArtist = user && profile?.role === "user" ? Boolean((await (await getSupabase())?.rpc("my_artist_id"))?.data) : false;
  return (
    <html lang="en" suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: `try{var t=localStorage.getItem("theme");if(t==="light"||t==="dark")document.documentElement.dataset.theme=t;if(sessionStorage.getItem("cued:intro")==="1")document.documentElement.dataset.intro="seen"}catch(e){}` }} />
      </head>
      <body>
        <LinkVisit />
        <header className="topnav">
          <div className="wrap nav">
            <LogoLink><Wordmark /> <small>BLR</small></LogoLink>
            <nav className="pills" aria-label="Main">
              {/* The page links. On phones they get their own full-width row under the logo (globals.css, "Phone nav"). */}
              <span className="navmain">
              <NavLinks links={profile?.role === "studio" ? [
                ["/dashboard", "Dashboard"],
                ...(studioSlug ? [[`/studios/${studioSlug}`, "My page", undefined, "My public page: what dancers see"] as [string, string, undefined, string]] : []),
              ] : [
                ...(isArtist ? [["/artist", "Artist"] as [string, string]] : []),
                ["/", "Workshops"],
                ["/artists", "Artists"],
                ["/regulars", "Regulars"],
                ["/studios", "Studios"],
                ["/about", "About us"],
              ]} />
              </span>
              <ThemeToggle />
              <NavLinks links={[
                !user ? ["/login", "Sign in", "navcta"] : profile?.role === "admin" ? ["/admin", "Admin", "navcta"] : profile?.role === "studio" ? ["/studio", "My studio", "navcta"]
                  : ["/me", <ProfileChip key="me" name={profile?.full_name || user.email?.split("@")[0] || "You"} photo={profile?.avatar_url ?? null} />, "navcta navme", "My profile"],
              ]} />
            </nav>
          </div>
        </header>
        {children}
        <footer className="site">
          <div className="wrap">
            <div className="footrow"><span>[Bengaluru]</span><p>Every dance workshop in the city, week by week. Find your main character moment.</p></div>
            <p className="footmark" aria-hidden="true">cue<b>D<DancerOnD /></b></p>
            <nav className="footlinks" aria-label="Policies"><Link href="/privacy">Privacy</Link><Link href="/terms">Terms</Link><Link href="/refunds">Refunds</Link><Link href="/contact">Contact</Link></nav>
            <div className="footbase"><span>© {new Date().getFullYear()} <span className="brandname">cueD</span></span><span>Made for dancers, by dancers</span></div>
          </div>
        </footer>
        {/* Vercel Web Analytics: page views, no cookies. Only reports on the Vercel deployment. */}
        <Analytics />
      </body>
    </html>
  );
}
