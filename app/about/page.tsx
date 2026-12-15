import Link from "next/link";
import { gradient } from "@/lib/styles";
import { Stunt } from "@/components/Stunt";
import { founderInitials } from "@/lib/about";
import { getAbout } from "@/lib/about-server";

// Saving in Admin → About page refreshes this page at once; this is only a fallback.
export const revalidate = 300;
export const metadata = {
  title: "About · cueD",
  description: "cueD is made for dancers, by dancers: every dance workshop in Bengaluru in one place. Meet the founders.",
};

/** The About page. Everything on it is edited in Admin → About page (lib/about.ts has the defaults). */
export default async function AboutPage() {
  const a = await getAbout();
  const paragraphs = a.story.split(/\n\s*\n/).map((p) => p.trim()).filter(Boolean);
  return (
    <>
      <section className="stage aboutstage">
        <Stunt pose="leap" className="herostunt" motion="bob" />
        <div className="wrap hero">
          <h1>{a.heading}{a.headingRed && <> <span>{a.headingRed}</span></>}</h1>
          {paragraphs.map((p, i) => <p key={i} className="meta-line" style={{ maxWidth: "60ch" }}>{p}</p>)}
        </div>
      </section>
      <main className="wrap about">
        {a.founders.length > 0 && (<>
          <div className="sechead" style={{ marginTop: 40 }}><h2>{a.foundersTitle}</h2><span>[{a.founders.length}]</span></div>
          <ul className="founders">
            {a.founders.map((f, i) => (
              <li key={`${f.name}-${i}`} className="founder">
                {f.photo
                  // eslint-disable-next-line @next/next/no-img-element
                  ? <img className="fphoto" src={f.photo} alt={f.name} width={400} height={500} loading="lazy" />
                  : <div className="fphoto" style={{ background: gradient(f.name) }} aria-hidden="true"><span>{founderInitials(f.name)}</span></div>}
                <div className="fbody">
                  <b>{f.name}</b>
                  {f.role && <span className="frole">{f.role}</span>}
                  {f.instagram && <a className="handle" href={`https://instagram.com/${f.instagram}`} target="_blank" rel="noopener noreferrer">@{f.instagram}</a>}
                </div>
              </li>
            ))}
          </ul>
        </>)}
        <section className="aboutcta">
          <div className="sechead"><h2>{a.contactTitle}</h2><span>[Say hi]</span></div>
          {(a.contactText || a.contactEmail) && (
            <p>{a.contactText}{a.contactText && a.contactEmail && " "}{a.contactEmail && <a href={`mailto:${a.contactEmail}`}>{a.contactEmail}</a>}</p>
          )}
          <div className="aboutlinks"><Link href="/" className="btn">See this week&apos;s workshops</Link><Link href="/studios" className="btn ghost">Browse studios</Link></div>
        </section>
      </main>
    </>
  );
}
