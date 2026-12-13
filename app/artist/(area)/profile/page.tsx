import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { requireArtistAction, requireArtistPage } from "@/lib/artist-auth";
import { saveMyArtistProfile } from "@/lib/artist-accounts";
import { MediaUpload } from "@/components/MediaUpload";
import { PendingButton } from "@/components/PendingButton";
import { KeepForm } from "@/components/KeepForm";
import { CopyButton } from "@/components/CopyButton";

export const dynamic = "force-dynamic";
export const metadata = { title: "Profile · Artist · cueD" };

/** Saves the artist's own profile. Live for studios straight away; no re-approval. */
async function saveProfile(formData: FormData): Promise<{ error: string } | undefined> {
  "use server";
  const { db, userId, artist } = await requireArtistAction();
  const r = await saveMyArtistProfile(db, userId, artist.id, Object.fromEntries(formData));
  if ("error" in r) return { error: r.error };
  revalidatePath("/artist", "layout");
  redirect("/artist/profile?saved=1");
}

/** Artist profile: name, photo, Instagram, phone, WhatsApp, bio, showreel, experience. No styles, no levels. */
export default async function ArtistProfile({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const sp = await searchParams;
  const { artist, contacts } = await requireArtistPage("/artist/profile");
  const c = contacts;
  const sameWa = !!c?.whatsapp && !!c.phone && c.whatsapp.slice(-10) === c.phone.replace(/\D/g, "").slice(-10);
  return (
    <>
      <div className="sechead" style={{ marginTop: 20 }}><h2>Your profile</h2>{sp.saved && <span className="ok" role="status">Saved. Studios see it now.</span>}</div>
      <div className="panel idcard" style={{ marginBottom: 12 }}>
        <div><p className="fine">cueD artist ID</p><p className="idcode">{artist.code}</p><p className="fine">Studios can find you by this ID.</p></div>
        <CopyButton text={artist.code} label="Copy ID" />
      </div>
      <KeepForm action={saveProfile} className="panel grid" errorClassName="err w4">
        <label className="field w2">Name<input id="name" name="name" required maxLength={80} defaultValue={artist.name} autoComplete="name" /></label>
        <label className="field w2">Instagram<input id="instagram" name="instagram" required defaultValue={artist.instagram ? `@${artist.instagram}` : ""} placeholder="@yourname" autoCapitalize="none" autoCorrect="off" spellCheck={false} /></label>
        <div className="w4"><MediaUpload kind="photo" name="photo_url" label="Photo" defaultUrl={artist.photo_url} scope="artist" hint="A clear photo of you. JPG, PNG or WebP." /></div>
        <label className="field w2">Phone<input id="phone" name="phone" type="tel" inputMode="tel" required defaultValue={c?.phone ?? ""} autoComplete="tel" /></label>
        <label className="field w2">WhatsApp<input id="whatsapp" name="whatsapp" type="tel" inputMode="tel" defaultValue={sameWa ? "" : c?.whatsapp ?? ""} placeholder="If different from your phone" /></label>
        <label className="row w4 fine"><input type="checkbox" name="whatsapp_same" defaultChecked={sameWa || !c?.whatsapp} /> WhatsApp is the same as my phone</label>
        <label className="field w4">Bio<textarea id="bio" name="bio" maxLength={1000} rows={4} defaultValue={c?.bio ?? ""} placeholder="A few lines about you and how you teach" /></label>
        <label className="field w4">Showreel<input id="showreel_url" name="showreel_url" type="url" defaultValue={c?.showreel_url ?? ""} placeholder="YouTube or Instagram link" /></label>
        <label className="field w4">Experience<textarea id="experience" name="experience" maxLength={500} rows={3} defaultValue={c?.experience ?? ""} placeholder="Shows, crews, studios you've taught at" /></label>
        <p className="fine w4">Studios on cueD can see your profile, phone and WhatsApp so they can reach you. Dancers can&apos;t.</p>
        <div className="row w4"><PendingButton>Save profile</PendingButton></div>
      </KeepForm>
    </>
  );
}
