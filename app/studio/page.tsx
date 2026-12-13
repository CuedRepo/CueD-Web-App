import Link from "next/link";
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { getSupabase, getViewer } from "@/lib/supabase";
import { getStudioPhotos, getStudios, getTeachers } from "@/lib/data";
import { GalleryEditor } from "@/components/GalleryEditor";
import { normalizeProfile, profileRpcArgs } from "@/lib/studio-profile";
import { StudioProfileFields } from "@/components/StudioProfileFields";
import { TeachersEditor } from "@/components/TeachersEditor";
import { gradient, initials } from "@/lib/styles";
import { normalizePolicy } from "@/lib/policy";
import { PolicyEditor } from "@/components/PolicyEditor";
import { anonClient, passwordProblem, PASSWORD_HINT, PW_MESSAGES, studioAuthPassword } from "@/lib/auth";
import { MediaUpload } from "@/components/MediaUpload";
import { KeepForm } from "@/components/KeepForm";
import { PendingButton } from "@/components/PendingButton";
import { getPaymentInfo, savePaymentInfo } from "@/lib/regulars-server";
import { canTakePayments } from "@/lib/regulars";
import type { SupabaseClient } from "@supabase/supabase-js";

export const dynamic = "force-dynamic";
export const metadata = { title: "My studio · cueD" };

async function updateProfile(formData: FormData) {
  "use server";
  const supabase = await getSupabase();
  const { profile } = await getViewer();
  if (!supabase || profile?.role !== "studio" || !profile.studio_id) redirect("/login?next=/studio");
  const s = (k: string) => String(formData.get(k) ?? "").trim();
  // Accept "12.93, 77.62" or a Google Maps link containing @lat,lng or ?q=lat,lng.
  const m = s("location").match(/(-?\d{1,2}\.\d+)\s*,\s*(-?\d{1,3}\.\d+)/);
  const profileFields = normalizeProfile((k) => (k === "facilities" ? formData.getAll(k) : formData.get(k)));
  const [a, b] = await Promise.all([
    supabase.rpc("update_my_studio_profile", profileRpcArgs(profileFields)),
    supabase.rpc("update_my_studio", {
    p_area: s("area") || null,
    p_address: s("address") || null,
    p_lat: m ? Number(m[1]) : null,
    p_lng: m ? Number(m[2]) : null,
    p_notify_email: s("notify_email") || null,
    p_instagram: s("instagram").replace(/^@/, "") || null,
    }),
  ]);
  revalidatePath("/studio");
  revalidatePath("/studios", "layout");
  revalidatePath("/");
  redirect(a.error || b.error ? "/studio?saveerr=1" : "/studio?saved=1");
}

async function savePolicy(formData: FormData) {
  "use server";
  const supabase = await getSupabase();
  const { profile } = await getViewer();
  if (!supabase || profile?.role !== "studio" || !profile.studio_id) redirect("/login?next=/studio");
  const p = normalizePolicy(formData.get("refund_policy_preset"), formData.get("refund_policy"));
  const { error } = await supabase.rpc("update_my_studio_policy", { p_preset: p.refund_policy_preset, p_text: p.refund_policy });
  revalidatePath("/studio");
  revalidatePath("/studios", "layout");
  revalidatePath("/");
  redirect(error ? "/studio?policy=err#policy" : "/studio?policy=1#policy");
}

/** UPI / QR / bank details for regular classes (migration 0038). Dancers see them only after tapping Join. */
async function savePayment(formData: FormData): Promise<{ error: string } | undefined> {
  "use server";
  const supabase = await getSupabase();
  const { profile } = await getViewer();
  if (!supabase || profile?.role !== "studio" || !profile.studio_id) redirect("/login?next=/studio");
  const r = await savePaymentInfo(supabase as unknown as SupabaseClient, profile.studio_id, Object.fromEntries(formData));
  // A problem comes back to the form (KeepForm), which shows it without reloading, so typed details aren't lost.
  if ("error" in r) return { error: r.error };
  revalidatePath("/studio");
  revalidatePath("/dashboard", "layout");
  revalidatePath("/regulars", "layout");
  redirect("/studio?pay=1#payment");
}

async function changePassword(formData: FormData) {
  "use server";
  const supabase = await getSupabase();
  const { user, profile } = await getViewer();
  if (!supabase || !user?.email || profile?.role !== "studio") redirect("/login?as=studio");
  const cur = String(formData.get("current") ?? ""), a = String(formData.get("password") ?? ""), b = String(formData.get("confirm") ?? "");
  if (a !== b) redirect("/studio?pw=match#account");
  const { data: st } = await supabase.from("studios").select("name").eq("id", profile.studio_id ?? "").maybeSingle();
  const problem = passwordProblem(a, { studioName: st?.name, current: cur });
  if (problem) redirect(`/studio?pw=${problem}#account`);
  // Check the current password on a throwaway client so the studio's own session isn't replaced.
  const check = await anonClient().auth.signInWithPassword({ email: user.email, password: studioAuthPassword(cur) });
  if (check.error) redirect("/studio?pw=current#account");
  const { error } = await supabase.auth.updateUser({ password: studioAuthPassword(a) });
  redirect(error ? "/studio?pw=failed#account" : "/studio?password=1#account");
}

async function signOutEverywhere() {
  "use server";
  const supabase = await getSupabase();
  await supabase?.auth.signOut({ scope: "global" });
  redirect("/login?as=studio");
}

const TEACHER_MSG: Record<string, string> = { saved: "Teacher saved", removed: "Teacher removed", moved: "Order updated", name: "Add the teacher's name.", err: "Couldn't save that. Try again." };
const PW_ERR: Record<string, string> = { ...PW_MESSAGES, match: "The two new passwords don't match.", current: "Your current password isn't right.", failed: "Couldn't update the password. Try again." };

export default async function MyStudio({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const sp = await searchParams;
  const { user, profile } = await getViewer();
  if (!user) redirect("/login?as=studio");
  if (profile?.role === "admin") redirect("/admin");
  if (profile?.role !== "studio" || !profile.studio_id) {
    return (
      <>
        <section className="stage"><div className="wrap hero small"><h1>For <span>studios</span></h1></div></section>
        <main className="wrap"><div className="panel narrow"><h1>Studio tools</h1><p>This account isn&apos;t a studio login. Studios sign in with their studio name under Sign in → Studio.</p><Link className="btn ghost" href="/me">Go to my profile</Link></div></main>
      </>
    );
  }
  const [studio, details, teachers, photos, pay] = await Promise.all([
    getStudios().then((all) => all.find((s) => s.id === profile.studio_id)),
    getSupabase().then((sb) => sb!.rpc("my_studio_private").maybeSingle()),
    getTeachers(profile.studio_id),
    getStudioPhotos(profile.studio_id),
    getSupabase().then((sb) => getPaymentInfo(sb as unknown as SupabaseClient, profile.studio_id!)),
  ]);
  const extra = (details.data ?? {}) as { notify_email?: string | null };
  const name = studio?.name ?? "Your studio";
  return (
    <>
      <section className="stage"><div className="wrap hero small"><h1>For <span>studios</span></h1></div></section>
      <main className="wrap">
        <div className="dashhead">
          <h1><span className="mono" style={{ background: gradient(name) }}>{initials(name)}</span>{name}</h1>
          <div className="row">
            <Link className="btn ghost" href="/dashboard">Dashboard</Link><Link className="btn" href="/submit">+ New workshop</Link>
            <form action="/auth/signout" method="post"><button className="btn ghost" type="submit">Sign out</button></form>
          </div>
        </div>
        {sp.saved && <p className="ok">Studio details saved</p>}
        {sp.saveerr && <p className="err" role="alert">Couldn&apos;t save every detail. Check the fields and try again.</p>}
        {sp.policy === "1" && <p className="ok">Refund policy saved</p>}
        {sp.teacher && <p className={sp.teacher === "err" || sp.teacher === "name" ? "err" : "ok"} role="status">{TEACHER_MSG[sp.teacher] ?? TEACHER_MSG.err}</p>}
        {sp.password && <p className="ok">Password updated</p>}
        {sp.weak && <p className="err" role="alert">Your password is easy to guess. Please change it below. <a href="#account">Change password ↓</a></p>}
        <div className="sechead" style={{ marginTop: 28 }}><h2>Studio details</h2></div>
        <form action={updateProfile} className="panel grid">
          <label className="field">Area<input id="area" name="area" defaultValue={studio?.area ?? ""} placeholder="Koramangala" /></label>
          <label className="field w2">Address<input id="address" name="address" defaultValue={studio?.address ?? ""} placeholder="Street, area, Bengaluru" /></label>
          <label className="field">Instagram<input id="instagram" name="instagram" defaultValue={studio?.instagram ?? ""} placeholder="@yourstudio" /></label>
          <label className="field w2">Map pin<input id="location" name="location" defaultValue={studio?.lat != null ? `${studio.lat}, ${studio.lng}` : ""} placeholder="Paste a Google Maps link or 12.93, 77.62" /></label>
          <label className="field w2">Email for new bookings<input id="notify_email" name="notify_email" type="email" defaultValue={extra.notify_email ?? ""} /></label>
          <StudioProfileFields s={studio ?? {}} idPrefix="sp" />
          <div className="row w4"><button className="btn" type="submit">Save details</button>{studio && <Link className="btn ghost" href={`/studios/${studio.slug}`}>See my page</Link>}</div>
        </form>

        <div className="sechead" style={{ marginTop: 28 }} id="photos"><h2>Photos</h2><span>Up to 12</span></div>
        <GalleryEditor studioId={profile.studio_id} photos={photos} />

        <div className="sechead" style={{ marginTop: 28 }} id="teachers"><h2>Teachers</h2></div>
        <TeachersEditor studioId={profile.studio_id} teachers={teachers} back="/studio" />

        <div className="sechead" style={{ marginTop: 28 }} id="payment"><h2>Payment details</h2><span>For regular classes</span></div>
        <KeepForm action={savePayment} className="panel grid" style={{ marginTop: 0 }} errorClassName="err w4">
          <p className="fine w4" style={{ marginTop: 0 }}>Dancers who join one of your regular classes pay you directly. cueD shows these details only to someone who taps Join, never on your public page.
            {!canTakePayments(pay) && <> <b>Add a UPI ID, a QR or a bank account</b> so dancers can pay; until then your classes only show &ldquo;Enquire on WhatsApp&rdquo;.</>}</p>
          {sp.pay && <p className="ok w4" role="status">Payment details saved</p>}
          <label className="field w2">Name dancers see<input id="pay-payee" name="payee_name" maxLength={80} placeholder={name} defaultValue={pay?.payee_name ?? ""} /></label>
          <label className="field w2">UPI ID<input id="pay-upi" name="upi_id" maxLength={100} placeholder="yourstudio@okhdfcbank" autoCapitalize="none" spellCheck={false} defaultValue={pay?.upi_id ?? ""} /></label>
          <div className="w4"><MediaUpload kind="photo" name="qr_url" label="UPI QR code" defaultUrl={pay?.qr_url} hint="The QR your bank or UPI app gives you, as a JPG, PNG or WebP screenshot." /></div>
          <label className="field w2">Account holder name<input id="pay-accname" name="bank_account_name" maxLength={100} defaultValue={pay?.bank_account_name ?? ""} /></label>
          <label className="field w2">IFSC<input id="pay-ifsc" name="bank_ifsc" maxLength={11} placeholder="HDFC0001234" autoCapitalize="characters" spellCheck={false} defaultValue={pay?.bank_ifsc ?? ""} /></label>
          <label className="field w2">Account number<input id="pay-acc" name="bank_account_no" inputMode="numeric" maxLength={24} autoComplete="off" defaultValue={pay?.bank_account_no ?? ""} /></label>
          <label className="field w2">Account number again<input id="pay-acc2" name="bank_account_no_confirm" inputMode="numeric" maxLength={24} autoComplete="off" defaultValue={pay?.bank_account_no ?? ""} /></label>
          <p className="fine w4">Bank details are optional. Leave every field empty and save to remove your payment details.</p>
          <div className="row w4"><PendingButton>Save payment details</PendingButton></div>
        </KeepForm>

        <div className="sechead" style={{ marginTop: 28 }} id="policy"><h2>Refund policy</h2>
          {sp.policy === "err" && <span className="err" role="alert">Couldn&apos;t save the policy. Try again.</span>}</div>
        <form action={savePolicy} className="panel grid" style={{ marginTop: 0 }}>
          <PolicyEditor idPrefix="policy" preset={studio?.refund_policy_preset} text={studio?.refund_policy} />
          <p className="fine w4">Changes apply to new bookings only.</p>
          <div className="row w4"><button className="btn" type="submit">Save policy</button></div>
        </form>

        <div className="sechead" style={{ marginTop: 28 }} id="account"><h2>Account &amp; security</h2></div>
        <div className="mapwrap" style={{ marginTop: 0 }}>
          <form action={changePassword} className="panel sheet-form">
            <h2 className="formhead">Change password</h2>
            {sp.pw && <p className="err" role="alert">{PW_ERR[sp.pw] ?? PW_ERR.failed}</p>}
            <label className="field">Current password<input name="current" type="password" autoComplete="current-password" required /></label>
            <label className="field">New password<input name="password" type="password" autoComplete="new-password" minLength={8} required /></label>
            <p className="fine">{PASSWORD_HINT}</p>
            <label className="field">Confirm new password<input name="confirm" type="password" autoComplete="new-password" minLength={8} required /></label>
            <div><button className="btn" type="submit">Update password</button></div>
          </form>
          <div className="panel sheet-form">
            <h2 className="formhead">Login</h2>
            <p className="fine">Username: <b>{name}</b>. Password resets go to {user.email}.</p>
            <form action={signOutEverywhere}><button className="btn ghost" type="submit">Sign out of all devices</button></form>
            <p className="fine">To sign out of just this device, use Sign out at the top of the page.</p>
          </div>
        </div>
      </main>
    </>
  );
}
