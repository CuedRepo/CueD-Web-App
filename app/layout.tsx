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
  description: "Find your main character moment. Every dance workshop in Bengaluru, week by week: artists, songs, studios, and how full each class is.",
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
              {!user ? <Link href="/login">Sign in</Link>
                : profile?.role === "admin" ? <Link href="/admin">Admin</Link>
                : profile?.role === "studio" ? <Link href="/studio">My studio</Link>
                : <Link href="/me">Me</Link>}
              <ThemeToggle />
            </nav>
          </div>
        </header>
        {children}
        <footer className="site wrap">Dancers WKND · Bengaluru</footer>
      </body>
    </html>
  );
}
