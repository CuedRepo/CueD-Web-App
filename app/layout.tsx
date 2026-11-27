import type { Metadata } from "next";
import Link from "next/link";
import { Inter, Inter_Tight, JetBrains_Mono } from "next/font/google";
import { getViewer } from "@/lib/supabase";
import { ThemeToggle } from "@/components/ThemeToggle";
import "./globals.css";

const display = Inter_Tight({ subsets: ["latin"], weight: ["400", "500", "600"], variable: "--font-display" });
const body = Inter({ subsets: ["latin"], variable: "--font-body" });
const mono = JetBrains_Mono({ subsets: ["latin"], weight: ["400", "500"], variable: "--font-mono" });

export const metadata: Metadata = {
  title: "Dancers WKND · Bengaluru dance workshops",
  description: "Every dance workshop in Bengaluru, week by week. Artists, songs, studios, and how full each class is.",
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
            <Link href="/" className="logo">Dancers WKND <small>Bengaluru</small></Link>
            <nav className="pills" aria-label="Main">
              <Link href="/">Workshops</Link>
              <Link href="/studios">Studios</Link>
              {profile?.role === "admin" ? <Link href="/admin">Admin</Link> : <Link href="/studio">For studios</Link>}
              {user ? <Link href="/me">Me</Link> : <Link href="/login">Sign in</Link>}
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
