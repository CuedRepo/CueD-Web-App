import type { Metadata } from "next";
import Link from "next/link";
import { Bricolage_Grotesque, Inter, JetBrains_Mono } from "next/font/google";
import { getViewer } from "@/lib/supabase";
import { ThemeToggle } from "@/components/ThemeToggle";
import "./globals.css";

const display = Bricolage_Grotesque({ subsets: ["latin"], weight: ["500", "700", "800"], variable: "--font-display" });
const body = Inter({ subsets: ["latin"], variable: "--font-body" });
const mono = JetBrains_Mono({ subsets: ["latin"], weight: ["500", "700"], variable: "--font-mono" });

export const metadata: Metadata = {
  title: "Dancers WKND · Bengaluru dance workshops",
  description: "Every dance workshop in Bengaluru in one spot, no cap. Who's teaching, the song, the studio, and how fast it's filling up.",
};

export default async function RootLayout({ children }: { children: React.ReactNode }) {
  const { user, profile } = await getViewer();
  return (
    <html lang="en" className={`${display.variable} ${body.variable} ${mono.variable}`} suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: `try{var t=localStorage.getItem("theme");if(t==="light"||t==="dark")document.documentElement.dataset.theme=t}catch(e){}` }} />
      </head>
      <body>
        <header className="topnav">
          <div className="wrap nav">
            <Link href="/" className="logo">Dancers <em>WKND</em> <small>BLR</small></Link>
            <nav className="pills" aria-label="Main">
              <Link href="/">Workshops</Link>
              <Link href="/studios">Studios</Link>
              {!user ? <Link href="/login">Log in</Link>
                : profile?.role === "admin" ? <Link href="/admin">Admin</Link>
                : profile?.role === "studio" ? <Link href="/studio">My studio</Link>
                : <Link href="/me">My era</Link>}
              <ThemeToggle />
            </nav>
          </div>
        </header>
        {children}
        <footer className="site wrap">Dancers WKND · made in Bengaluru for the movers, fr</footer>
      </body>
    </html>
  );
}
