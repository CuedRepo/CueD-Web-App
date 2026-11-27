import type { Metadata } from "next";
import Link from "next/link";
import { Bricolage_Grotesque, Inter, JetBrains_Mono } from "next/font/google";
import { getViewer } from "@/lib/supabase";
import "./globals.css";

const display = Bricolage_Grotesque({ subsets: ["latin"], weight: ["500", "800"], variable: "--font-display" });
const body = Inter({ subsets: ["latin"], variable: "--font-body" });
const mono = JetBrains_Mono({ subsets: ["latin"], weight: ["500"], variable: "--font-mono" });

export const metadata: Metadata = {
  title: "Dancers WKND · Bengaluru dance workshops",
  description: "Every dance workshop in Bengaluru in one place. Filter by date, style, studio or choreographer and book on the official page.",
};

export default async function RootLayout({ children }: { children: React.ReactNode }) {
  const { user, profile } = await getViewer();
  return (
    <html lang="en" className={`${display.variable} ${body.variable} ${mono.variable}`}>
      <body>
        <div className="wrap">
          <header className="site-head">
            <Link href="/" className="brand">
              <b>Dancers <span>WKND</span></b>
              <span className="city">Bengaluru</span>
            </Link>
            <nav className="nav" aria-label="Main">
              <Link href="/">Workshops</Link>
              <Link href="/studios">Studios</Link>
              {profile?.role === "admin" ? <Link href="/admin">Admin</Link> : <Link href="/studio">Studio login</Link>}
              {user && <Link href="/auth/signout">Sign out</Link>}
            </nav>
          </header>
          {children}
          <footer className="site">Dancers WKND · Listings link to each studio&apos;s official registration page.</footer>
        </div>
      </body>
    </html>
  );
}
