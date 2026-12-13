import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { getViewer } from "@/lib/supabase";
import { getStudio } from "@/lib/data";
import { getPublicRegulars } from "@/lib/regulars-public";
import { RegularsStudio } from "@/components/RegularsStudio";
import { CameraIcon, ChatIcon, PhoneIcon, RouteIcon } from "@/components/Icons";
import { directions } from "@/lib/maps";
import { policyText } from "@/lib/policy";
import { ratingLabel, safeUrl, whatsappUrl } from "@/lib/studio-profile";

export const revalidate = 60;

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }) {
  const studio = await getStudio((await params).slug);
  if (!studio) return { title: "Studio not found · cueD" };
  return {
    title: `Regular classes at ${studio.name} · cueD`,
    description: `Weekly dance classes at ${studio.name}${studio.area ? `, ${studio.area}` : ""}, Bengaluru: times, teachers and prices. Try a class, then join.`,
  };
}

/** One studio's regular classes: by class or as a week, with Join (pay the studio directly) and Enquire. */
export default async function StudioRegulars({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const [studio, { profile }] = await Promise.all([getStudio(slug), getViewer()]);
  if (!studio) notFound();
  // A studio login sees only its own page (as a preview), never another studio's.
  const isStudio = profile?.role === "studio" && !!profile.studio_id;
  if (isStudio && profile.studio_id !== studio.id) redirect("/dashboard");
  const [entry] = await getPublicRegulars(slug);
  if (!entry && !isStudio) notFound();

  const ext = { target: "_blank", rel: "noopener noreferrer" } as const;
  const wa = whatsappUrl(studio);
  const rating = ratingLabel(studio);
  const actions = [
    wa && <a key="wa" className="act wa" href={wa} {...ext}><ChatIcon /> WhatsApp</a>,
    studio.phone && <a key="call" className="act" href={`tel:${studio.phone}`}><PhoneIcon /> Call</a>,
    studio.instagram && <a key="ig" className="act" href={`https://instagram.com/${studio.instagram}`} {...ext}><CameraIcon /> Instagram</a>,
    <a key="dir" className="act" href={directions(studio)} {...ext}><RouteIcon /> Directions</a>,
  ].filter(Boolean);
  const mapsLink = safeUrl(studio.google_maps_url);

  return (
    <>
      <section className="stage">
        <div className="wrap hero small">
          <p className="meta-line"><Link href="/regulars">← All regulars</Link></p>
          <h1>{studio.name}</h1>
          <p className="meta-line studiometa">
            {(studio.address || studio.area) && <span>{studio.address ?? studio.area}</span>}
            {rating && (mapsLink ? <a className="ratechip" href={mapsLink} {...ext}>{rating}</a> : <span className="ratechip">{rating}</span>)}
            {entry && <span>{entry.classes.length} regular {entry.classes.length === 1 ? "class" : "classes"}</span>}
            <Link href={`/studios/${studio.slug}`}>Workshops &amp; studio info</Link>
          </p>
          <div className="actions">{actions}</div>
        </div>
      </section>
      <main className="wrap">
        {isStudio && <p className="fine" style={{ marginTop: 16 }}>This is how dancers see your regular classes. Manage them in <Link href="/dashboard/regulars">Dashboard → Regulars</Link>.</p>}
        {entry
          ? <RegularsStudio classes={entry.classes} studio={studio.name} payments={entry.payments} whatsapp={studio.whatsapp ?? null} canJoin={!isStudio} />
          : <p className="fine" style={{ marginTop: 24 }}>No regular classes are showing yet. Add one in your dashboard.</p>}
        <section className="sect">
          <details className="panel policysect">
            <summary>Refund policy</summary>
            <div className="policy"><p>{policyText(studio)}</p></div>
          </details>
        </section>
      </main>
    </>
  );
}
