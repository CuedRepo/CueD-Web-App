import type { Metadata } from "next";
import Link from "next/link";
import { Bricolage_Grotesque, Inter, JetBrains_Mono } from "next/font/google";
import { getViewer } from "@/lib/supabase";
import { ThemeToggle } from "@/components/ThemeToggle";
import { NavLinks } from "@/components/NavLinks";
import { Wordmark } from "@/components/Wordmark";
import "./globals.css";

const display = Bricolage_Grotesque({ subsets: ["latin"], weight: ["500", "700", "800"], variable: "--font-display" });
const body = Inter({ subsets: ["latin"], variable: "--font-body" });
const mono = JetBrains_Mono({ subsets: ["latin"], weight: ["500", "700"], variable: "--font-mono" });

export const metadata: Metadata = {
  title: "cueD · Bengaluru dance workshops",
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
            <Link href="/" className="logo" aria-label="cueD home"><Wordmark /> <small>BLR</small></Link>
            <nav className="pills" aria-label="Main">
              <NavLinks links={[
                ["/", "Workshops", "hide-sm"],
                ["/studios", "Studios"],
              ]} />
              <ThemeToggle />
              <NavLinks links={[
                !user ? ["/login", "Sign in", "navcta"] : profile?.role === "admin" ? ["/admin", "Admin", "navcta"] : profile?.role === "studio" ? ["/studio", "My studio", "navcta"] : ["/me", "Me", "navcta"],
              ]} />
            </nav>
          </div>
        </header>
        {children}
        <footer className="site wrap">cueD · Bengaluru</footer>
      </body>
    </html>
  );
}
