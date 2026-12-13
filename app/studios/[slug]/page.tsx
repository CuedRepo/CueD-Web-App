import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { getViewer } from "@/lib/supabase";
import { getStudio, getStudioPhotos, getTeachers, getUpcomingWorkshops, isStudioUnclaimed } from "@/lib/data";
import { StudioGallery } from "@/components/StudioGallery";
import { WorkshopBrowser } from "@/components/WorkshopBrowser";
import { StudioMap } from "@/components/StudioMap";
import { AlertSignup } from "@/components/AlertSignup";
import { whatsappChannelUrl } from "@/lib/alerts-server";
import { CameraIcon, ChatIcon, PhoneIcon, RouteIcon } from "@/components/Icons";
import { directions } from "@/lib/maps";
import { policyText } from "@/lib/policy";
import { FACILITIES } from "@/lib/facilities";
import { ratingLabel, safeUrl, whatsappUrl } from "@/lib/studio-profile";
import { gradient, initials } from "@/lib/styles";
import type { Studio } from "@/lib/types";
import { getPublicRegulars } from "@/lib/regulars-public";
import { classWhen } from "@/lib/regulars";
import { fmtINR } from "@/lib/format";

export const revalidate = 60;

const SITE = process.env.NEXT_PUBLIC_SITE_URL ?? "https://www.getcued.in";

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }) {
  const studio = await getStudio((await params).slug);
  if (!studio) return { title: "Studio not found · cueD" };
  const fallback = `Dance workshops at ${studio.name}${studio.area ? `, ${studio.area}` : ""}, Bengaluru. See who's teaching, the songs, and how full each class is.`;
  return {
    title: `${studio.name} · cueD`,
    description: studio.about ? studio.about.slice(0, 160) : fallback,
  };
}

/** schema.org LocalBusiness data for search engines. */
function jsonLd(s: Studio) {
  const data: Record<string, unknown> = {
    "@context": "https://schema.org",
    "@type": "LocalBusiness",
    name: s.name,
    url: `${SITE}/studios/${s.slug}`,
    ...(s.about ? { description: s.about } : {}),
    ...(s.address || s.area ? { address: { "@type": "PostalAddress", streetAddress: s.address ?? s.area, addressLocality: "Bengaluru", addressCountry: "IN" } } : {}),
    ...(s.lat != null && s.lng != null ? { geo: { "@type": "GeoCoordinates", latitude: s.lat, longitude: s.lng } } : {}),
    ...(s.phone ? { telephone: s.phone } : {}),
    ...(safeUrl(s.cover_image_url) ? { image: s.cover_image_url } : {}),
    ...(s.instagram ? { sameAs: [`https://instagram.com/${s.instagram}`] } : {}),
  };
  // `<` is escaped so text from a studio can never close the script tag.
  return JSON.stringify(data).replace(/</g, "\\u003c");
}

export default async function StudioPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const [studio, { profile }] = await Promise.all([getStudio(slug), getViewer()]);
  if (!studio) notFound();
  // A studio login sees only its own public page, not other studios'.
  if (profile?.role === "studio" && profile.studio_id && profile.studio_id !== studio.id) redirect("/dashboard");
  const [workshops, teachers, photos, unclaimed, [regulars]] = await Promise.all([
    getUpcomingWorkshops().then((all) => all.filter((w) => w.studio.slug === slug)),
    getTeachers(studio.id),
    getStudioPhotos(studio.id),
    isStudioUnclaimed(studio.id),
    getPublicRegulars(slug),
  ]);
  const claimHref = `mailto:admin@getcued.in?subject=${encodeURIComponent(`Claim ${studio.name} on cueD`)}`;

  const rating = ratingLabel(studio);
  const mapsLink = safeUrl(studio.google_maps_url);
  const wa = whatsappUrl(studio);
  const facilities = FACILITIES.filter((f) => studio.facilities?.includes(f.key));
  const cover = safeUrl(studio.cover_image_url);
  const ext = { target: "_blank", rel: "noopener noreferrer" } as const;

  const actions = [
    wa && <a key="wa" className="act wa" href={wa} {...ext}><ChatIcon /> WhatsApp</a>,
    studio.phone && <a key="call" className="act" href={`tel:${studio.phone}`}><PhoneIcon /> Call</a>,
    studio.instagram && <a key="ig" className="act" href={`https://instagram.com/${studio.instagram}`} {...ext}><CameraIcon /> Instagram</a>,
    <a key="dir" className="act" href={directions(studio)} {...ext}><RouteIcon /> Directions</a>,
  ].filter(Boolean);

  const about = studio.about || studio.hours;
  const map = studio.lat != null;

  return (
    <>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: jsonLd(studio) }} />
      <WorkshopBrowser
        workshops={workshops}
        studios={[studio]}
        lockStudio={slug}
        cover={cover}
        hero={
          <>
            <h1>{studio.name}</h1>
            <p className="meta-line studiometa">
              {(studio.address || studio.area) && <span>{studio.address ?? studio.area}</span>}
              {rating && (mapsLink
                ? <a className="ratechip" href={mapsLink} {...ext} aria-label={`${rating.replace("★", "Rated")} on Google Maps`}>{rating}</a>
                : <span className="ratechip">{rating}</span>)}
              {studio.website && <a href={studio.website} {...ext}>Website ↗</a>}
            </p>
            <div className="actions">{actions}</div>
          </>
        }
        top={
          <>
            {unclaimed && (
              <section className="sect" id="claim">
                <div className="panel claim">
                  <p><b>Unclaimed page.</b> {studio.name} isn&apos;t on cueD yet. These workshops are copied from the studio&apos;s own website each day, and you book them there.</p>
                  <p>Is this your studio? <a href={claimHref}>Claim it</a> to manage your listings, or ask us to take them down.</p>
                </div>
              </section>
            )}
            {(about || map) && (
              <section className={`sect studioinfo${about && map ? " two" : ""}`}>
                {about && (
                  <div className="panel">
                    <h2 className="formhead">About</h2>
                    {studio.about && <p className="about">{studio.about}</p>}
                    {studio.hours && <p className="hours"><b>Hours</b> {studio.hours}</p>}
                  </div>
                )}
                {map && <StudioMap studios={[studio]} height={about ? 220 : 260} />}
              </section>
            )}
            {regulars && (
              <section className="sect" aria-labelledby="reg-h">
                <div className="sechead"><h2 id="reg-h">Regular classes</h2>
                  <span>{regulars.classes.length} weekly · from {fmtINR(Math.min(...regulars.classes.map((c) => c.price_monthly_inr)))}/month</span></div>
                <ul className="reglist panel">
                  {regulars.classes.map((c) => (
                    <li key={c.id}>
                      <b>{c.title}</b><span>{classWhen(c)}</span><span className="fine">{[c.teacher?.name, c.level].filter(Boolean).join(" · ")}</span>
                      <span>{fmtINR(c.price_monthly_inr)}/mo</span>
                      {c.status === "full" ? <span className="pill due">Full</span> : c.trial_price_inr != null ? <span className="pill live">{c.trial_price_inr === 0 ? "Free trial" : "Trial"}</span> : <span />}
                    </li>
                  ))}
                </ul>
                <p style={{ marginTop: 12 }}><Link className="btn" href={`/regulars/${studio.slug}`}>See timetable and join →</Link></p>
              </section>
            )}
            {photos.length > 0 && (
              <section className="sect" aria-labelledby="gal-h">
                <div className="sechead"><h2 id="gal-h">Gallery</h2><span>{photos.length} photo{photos.length === 1 ? "" : "s"}</span></div>
                <StudioGallery studio={studio.name} photos={photos.map((p) => ({ id: p.id, url: p.url }))} />
              </section>
            )}
            {facilities.length > 0 && (
              <section className="sect" aria-labelledby="fac-h">
                <div className="sechead"><h2 id="fac-h">Facilities</h2></div>
                <ul className="facs">{facilities.map((f) => <li key={f.key}><span aria-hidden="true">{f.icon}</span>{f.label}</li>)}</ul>
              </section>
            )}
            {teachers.length > 0 && (
              <section className="sect" aria-labelledby="tch-h">
                <div className="sechead"><h2 id="tch-h">Teachers</h2></div>
                <ul className="teachers">
                  {teachers.map((t) => {
                    const photo = safeUrl(t.photo_url);
                    return (
                      <li key={t.id}>
                        <span className="tav" style={photo ? { backgroundImage: `url("${photo}")` } : { background: gradient(t.name) }} aria-hidden="true">{photo ? null : initials(t.name)}</span>
                        <b>{t.name}</b>
                        {t.instagram && <a href={`https://instagram.com/${t.instagram}`} {...ext} title={`@${t.instagram}`}>@{t.instagram}</a>}
                      </li>
                    );
                  })}
                </ul>
              </section>
            )}
            {!unclaimed && <section className="sect">
              <details className="panel policysect">
                <summary>Refund policy</summary>
                <div className="policy"><p>{policyText(studio)}</p></div>
              </details>
            </section>}
          </>
        }
      />
      <div className="wrap"><AlertSignup source={`studio:${studio.slug}`} studio={studio.name} whatsapp={whatsappChannelUrl()} /></div>
    </>
  );
}
