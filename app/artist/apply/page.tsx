import Link from "next/link";
import { redirect } from "next/navigation";
import { cookies } from "next/headers";
import { after } from "next/server";
import { getSupabase, getViewer } from "@/lib/supabase";
import { findClaimable, getLatestApplication, getMyArtist, submitApplication } from "@/lib/artist-accounts";
import { parseInstagramHandle } from "@/lib/instagram";
import { notifyAdminsOfApplication } from "@/lib/notify";
import { gradient, initials } from "@/lib/styles";
import { fmtDay, istDay } from "@/lib/format";
import { MediaUpload } from "@/components/MediaUpload";
import { PendingButton } from "@/components/PendingButton";
import type { Artist } from "@/lib/artist-core";

export const dynamic = "force-dynamic";
export const metadata = { title: "Apply as an artist · cueD" };

const FIELDS = ["name", "instagram", "phone", "whatsapp", "whatsapp_same", "bio", "showreel_url", "experience", "photo_url"] as const;
type Draft = Partial<Record<(typeof FIELDS)[number], string>>;
const DRAFT_COOKIE = "artist_apply_draft";

/** Sends the application. On a problem, what was typed rides back in a 2-minute cookie so nothing is lost. */
async function sendApplication(formData: FormData) {
  "use server";
  const supabase = await getSupabase();
  const { user, profile } = await getViewer();
  if (!supabase || !user) redirect("/login?as=artist&next=/artist/apply");
  const claim = String(formData.get("claim") ?? "").trim().toUpperCase() || null;
  const r = await submitApplication(supabase, user.id, profile?.role, Object.fromEntries(formData), claim);
  if ("error" in r) {
    const draft: Draft = {};
    for (const k of FIELDS) draft[k] = String(formData.get(k) ?? "").slice(0, 1000);
    (await cookies()).set(DRAFT_COOKIE, JSON.stringify(draft), { path: "/artist/apply", maxAge: 120, httpOnly: true, sameSite: "lax", secure: true });
    redirect(`/artist/apply?${new URLSearchParams({ err: r.error.slice(0, 160), ...(claim ? { claim } : { fresh: "1" }) })}`);
  }
  after(() => notifyAdminsOfApplication(r.id));
  redirect("/artist/apply?sent=1");
}

function ArtistCard({ a }: { a: Artist }) {
  return (
    <div className="apick-sel">
      {a.photo_url
        // eslint-disable-next-line @next/next/no-img-element
        ? <img className="apick-av" src={a.photo_url} alt="" width={36} height={36} />
        : <span className="apick-av" style={{ background: gradient(a.name) }} aria-hidden="true">{initials(a.name)}</span>}
      <span className="apick-who"><b>{a.name}</b><small>{a.instagram ? `@${a.instagram} · ` : ""}<span className="apick-code">{a.code}</span></small></span>
    </div>
  );
}

const Frame = ({ children }: { children: React.ReactNode }) => (
  <>
    <section className="stage"><div className="wrap hero small"><h1>Artists on <span>cueD</span></h1></div></section>
    <main className="wrap"><div className="panel narrow sheet-form" style={{ marginTop: 20 }}>{children}</div></main>
  </>
);

/** Apply for an artist account (signed-in people only). Approved artists go to /artist. */
export default async function ApplyPage({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const sp = await searchParams;
  const { user, profile } = await getViewer();
  if (!user) redirect(`/login?as=artist&next=${encodeURIComponent(`/artist/apply${sp.code ? `?code=${encodeURIComponent(sp.code)}` : ""}`)}`);
  if (profile?.role === "admin") redirect("/admin");
  if (profile?.role === "studio") {
    return <Frame><h2 className="formhead">This is a studio login</h2><p>A studio account belongs to the studio, not a person, so it can&apos;t be an artist. Sign out and sign in with your own Google, email or phone to apply.</p><Link className="btn ghost" href="/dashboard">Back to the dashboard</Link></Frame>;
  }
  const mine = await getMyArtist(user.id);
  if (mine?.artist.status === "approved") redirect("/artist");
  if (mine?.artist.status === "suspended") {
    return <Frame><h2 className="formhead">Your artist account is paused</h2><p>Contact the cueD team if you think this is a mistake.</p><Link className="btn ghost" href="/me">Back to my profile</Link></Frame>;
  }
  const latest = await getLatestApplication(user.id);
  if (latest?.status === "pending") {
    return (
      <Frame>
        <h2 className="formhead">{sp.sent ? "Application received" : "Your application is in"}</h2>
        <p>We&apos;ll email you once you&apos;re approved. It usually takes a day or two.</p>
        <p className="fine">Sent {fmtDay(istDay(latest.created_at))} as <b>{latest.name}</b> (@{latest.instagram}).</p>
        <Link className="btn ghost" href="/me">Back to my profile</Link>
      </Frame>
    );
  }

  // Are you already on cueD? From an invite link (?code=), a handle lookup (?ig=), or a confirmed claim (?claim=).
  const claimed = sp.claim ? await findClaimable({ code: sp.claim }) : null;
  const igLookup = sp.ig ? parseInstagramHandle(sp.ig) : null;
  const candidate = !claimed && !sp.fresh ? (sp.code ? await findClaimable({ code: sp.code }) : igLookup ? await findClaimable({ instagram: igLookup }) : null) : null;
  let draft: Draft | null = null;
  if (sp.err) {
    try { draft = JSON.parse((await cookies()).get(DRAFT_COOKIE)?.value ?? "null") as Draft | null; } catch { draft = null; }
  }
  const prev = latest?.status === "rejected" ? latest : null;
  const v = (k: keyof Draft, fallback: string | null | undefined) => draft?.[k] ?? fallback ?? "";
  const sameWa = draft ? draft.whatsapp_same === "on" : !prev?.whatsapp || prev.whatsapp.slice(-10) === prev.phone.replace(/\D/g, "").slice(-10);

  return (
    <Frame>
      {prev && (
        <div className="notice" role="status">
          <p><b>We couldn&apos;t approve your last application.</b></p>
          {prev.admin_note && <p>{prev.admin_note}</p>}
          <p className="fine">Update your details below and apply again.</p>
        </div>
      )}
      {sp.err && <p className="err" role="alert">{sp.err}</p>}

      {candidate ? (
        <>
          <h2 className="formhead">Is this you?</h2>
          <p>A studio already listed you on cueD:</p>
          <ArtistCard a={candidate} />
          <div className="row">
            <Link className="btn" href={`/artist/apply?claim=${candidate.code}`}>Yes, that&apos;s me</Link>
            <Link className="btn ghost" href="/artist/apply?fresh=1">No, that&apos;s not me</Link>
          </div>
          <p className="fine">The cueD team checks every claim before your account goes live.</p>
        </>
      ) : (
        <>
          {!claimed && !sp.fresh && !sp.err && (
            <form method="get" action="/artist/apply" className="sheet-form" role="search">
              <h2 className="formhead">Are you already on cueD?</h2>
              <p className="fine">If a studio has listed a workshop with you, type your Instagram handle and we&apos;ll find you.</p>
              <div className="row">
                <label className="field" style={{ flex: "1 1 200px" }}>Instagram<input name="ig" defaultValue={sp.ig ?? ""} placeholder="@yourname" autoCapitalize="none" autoCorrect="off" spellCheck={false} /></label>
                <button className="btn ghost" type="submit">Find me</button>
              </div>
              {sp.ig && <p className="fine">{igLookup === false ? "That doesn't look like a handle." : `No listed artist with @${igLookup}. Fill in your details below.`}</p>}
            </form>
          )}
          {claimed && (
            <>
              <h2 className="formhead">Claiming your cueD profile</h2>
              <ArtistCard a={claimed} />
              <p className="fine">Fill in the rest and send. We&apos;ll link your account to {claimed.code} once we&apos;ve checked it&apos;s you. <Link href="/artist/apply?fresh=1">Not you?</Link></p>
            </>
          )}
          <form action={sendApplication} className="sheet-form" style={{ marginTop: 8 }}>
            {!claimed && <h2 className="formhead">{prev ? "Apply again" : "Apply as an artist"}</h2>}
            {claimed && <input type="hidden" name="claim" value={claimed.code} />}
            <label className="field">Name<input name="name" required maxLength={80} autoComplete="name" defaultValue={v("name", prev?.name ?? claimed?.name ?? profile?.full_name)} /></label>
            <label className="field">Instagram<input name="instagram" required placeholder="@yourname" autoCapitalize="none" autoCorrect="off" spellCheck={false}
              defaultValue={v("instagram", prev ? `@${prev.instagram}` : claimed?.instagram ? `@${claimed.instagram}` : igLookup ? `@${igLookup}` : "")} /></label>
            <MediaUpload kind="photo" name="photo_url" label="Photo (optional)" scope="artist" defaultUrl={v("photo_url", prev?.photo_url) || null} hint="A clear photo of you. JPG, PNG or WebP." />
            <label className="field">Phone<input name="phone" type="tel" inputMode="tel" required autoComplete="tel" defaultValue={v("phone", prev?.phone ?? profile?.phone)} placeholder="10-digit mobile" /></label>
            <label className="row fine"><input type="checkbox" name="whatsapp_same" defaultChecked={sameWa} /> WhatsApp is the same as my phone</label>
            <label className="field">WhatsApp (if different)<input name="whatsapp" type="tel" inputMode="tel" defaultValue={v("whatsapp", sameWa ? "" : prev?.whatsapp)} /></label>
            <label className="field">Bio<textarea name="bio" maxLength={1000} rows={4} defaultValue={v("bio", prev?.bio)} placeholder="A few lines about you and how you teach" /></label>
            <label className="field">Showreel<input name="showreel_url" type="url" defaultValue={v("showreel_url", prev?.showreel_url)} placeholder="YouTube or Instagram link" /></label>
            <label className="field">Experience<textarea name="experience" maxLength={500} rows={3} defaultValue={v("experience", prev?.experience)} placeholder="Shows, crews, studios you've taught at" /></label>
            <p className="fine">Studios on cueD will see your profile, phone and WhatsApp so they can reach you. Dancers won&apos;t.</p>
            <PendingButton className="btn big" pendingText="Sending…">Send application</PendingButton>
          </form>
        </>
      )}
    </Frame>
  );
}
