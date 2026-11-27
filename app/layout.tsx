import type { Metadata } from "next";
import Link from "next/link";
import { Bricolage_Grotesque, Inter, JetBrains_Mono } from "next/font/google";
import { getViewer } from "@/lib/supabase";
import "./globals.css";

const display = Bricolage_Grotesque({ subsets: ["latin"], weight: ["500", "700", "800"], variable: "--font-display" });
const body = Inter({ subsets: ["latin"], variable: "--font-body" });
const mono = JetBrains_Mono({ subsets: ["latin"], weight: ["500", "700"], variable: "--font-mono" });

export const metadata: Metadata = {
  title: "Dancers WKND · Bengaluru dance workshops",
  description: "Every dance workshop in Bengaluru, week by week. Artists, songs, studios, and how full each class is.",
};

export default async function RootLayout({ children }: { children: React.ReactNode }) {
  const { user, profile } = await getViewer();
  return (
    <html lang="en" className={`${display.variable} ${body.variable} ${mono.variable}`}>
      <body>
        <header className="topnav">
          <div className="wrap nav">
            <Link href="/" className="logo">Dancers <em>WKND</em> <small>BLR</small></Link>
            <nav className="pills" aria-label="Main">
              <Link href="/">Workshops</Link>
              <Link href="/studios">Studios</Link>
              {profile?.role === "admin" ? <Link href="/admin">Admin</Link> : <Link href="/studio">For studios</Link>}
              {user && <Link href="/auth/signout">Sign out</Link>}
            </nav>
          </div>
        </header>
        {children}
        <footer className="site wrap">Dancers WKND · Bengaluru · book on each studio&apos;s own page</footer>
      </body>
    </html>
  );
}
