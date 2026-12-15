import Link from "next/link";
import { gradient } from "@/lib/styles";
import { Stunt } from "@/components/Stunt";

export const metadata = {
  title: "About · cueD",
  description: "cueD is made for dancers, by dancers: every dance workshop in Bengaluru in one place. Meet the founders.",
};

/** The founders. Photos go in public/founders/ (then set photo: "/founders/<file>"); without one, initials are drawn. */
const FOUNDERS: { name: string; role: string; bio: string; instagram?: string; photo?: string }[] = [
  {
    name: "Nikhil Agarwal",
    role: "Co-founder",
    bio: "Accenture by day, dance floor by night. Nikhil swaps meetings for eight-counts the moment the laptop shuts, and built cueD so no dancer in Bengaluru misses the class they'd have loved.",
    instagram: "_.nikhil.agarwal._",
    photo: "/founders/nikhil.webp",
  },
  {
    name: "Parag Bramh",
    role: "Co-founder",
    bio: "Ships code at Honeywell. Ships choreo everywhere else. An SDE-2 who debugs software and footwork with the same focus, Parag makes sure cueD runs as clean as his routines.",
    instagram: "par_aag_",
    photo: "/founders/parag.webp",
  },
];

const initials = (name: string) => name.trim().split(/\s+/).map((w) => w[0]).slice(0, 2).join("").toUpperCase();

export default function AboutPage() {
  return (
    <>
      <section className="stage aboutstage">
        <Stunt pose="leap" className="herostunt" motion="bob" />
        <div className="wrap hero">
          <h1>Made for dancers, <span>by dancers.</span></h1>
          <p className="meta-line" style={{ maxWidth: "60ch" }}>
            Finding a workshop in Bengaluru meant scrolling a dozen Instagram pages and DMing for
            the price. cueD puts every workshop in the city in one place: who&apos;s teaching, which song, where, and
            how full the class is.
          </p>
        </div>
      </section>
      <main className="wrap about">
        <div className="sechead" style={{ marginTop: 40 }}><h2>The founders</h2><span>[{FOUNDERS.length}]</span></div>
        <ul className="founders">
          {FOUNDERS.map((f) => (
            <li key={f.name} className="founder">
              {f.photo
                // eslint-disable-next-line @next/next/no-img-element
                ? <img className="fphoto" src={f.photo} alt={f.name} width={400} height={500} loading="lazy" />
                : <div className="fphoto" style={{ background: gradient(f.name) }} aria-hidden="true"><span>{initials(f.name)}</span></div>}
              <div className="fbody">
                <b>{f.name}</b>
                <span className="frole">{f.role}</span>
                <p>{f.bio}</p>
                {f.instagram && <a className="handle" href={`https://instagram.com/${f.instagram}`} target="_blank" rel="noopener noreferrer">@{f.instagram}</a>}
              </div>
            </li>
          ))}
        </ul>
        <section className="aboutcta">
          <div className="sechead"><h2>Get in touch</h2><span>[Say hi]</span></div>
          <p>Run a studio or teach workshops? We&apos;d love to list you. Questions, ideas or just want to say hi? Write to us at <a href="mailto:admin@getcued.in">admin@getcued.in</a></p>
          <div className="aboutlinks"><Link href="/" className="btn">See this week&apos;s workshops</Link><Link href="/studios" className="btn ghost">Browse studios</Link></div>
        </section>
      </main>
    </>
  );
}
