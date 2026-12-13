import Link from "next/link";
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { appleSignIn, getSupabase, getViewer } from "@/lib/supabase";
import { fmtDay, fmtRange, istDay } from "@/lib/format";
import { gradient, initials } from "@/lib/styles";
import { getAdminSupabase } from "@/lib/admin";
import { testBookingsAllowed } from "@/lib/bookings";
import { payStatus } from "@/lib/pay-status";
import { getMyArtist } from "@/lib/artist-accounts";
import { KeepForm } from "@/components/KeepForm";
import { PendingButton } from "@/components/PendingButton";

export const dynamic = "force-dynamic";
export const metadata = { title: "My profile · cueD" };

/** Problems come back as { error } and show in the form (KeepForm), keeping what was typed. */
async function saveProfile(formData: FormData): Promise<{ error: string } | undefined> {
  "use server";
  const supabase = await getSupabase();
  if (!supabase) redirect("/login");
  // getViewer also creates a missing profile row; without one the update below changes nothing.
  const { user, profile } = await getViewer();
  if (!user) redirect("/login?next=/me");
  if (!profile) return { error: SAVE_ERR.save };
  const s = (k: string) => String(formData.get(k) ?? "").trim();
  // Same rule as the booking form: a 10-digit mobile, optionally with +91.
  const digits = s("phone").replace(/\D/g, "");
  const phone = digits === "" ? null : digits.length === 10 ? digits : digits.length === 12 && digits.startsWith("91") ? `+${digits}` : undefined;
  if (phone === undefined) return { error: SAVE_ERR.phone };
  if (s("full_name") && !/^\p{L}[\p{L}\p{M} .'-]{0,79}$/u.test(s("full_name"))) return { error: SAVE_ERR.name };
  const ageRaw = s("age"), age = Number(ageRaw);
  if (ageRaw && !(Number.isInteger(age) && age >= 5 && age <= 100)) return { error: SAVE_ERR.age };
  const { error } = await supabase.rpc("update_my_profile", {
    p_full_name: s("full_name").slice(0, 80) || null,
    p_phone: phone,
    p_age: ageRaw ? age : null,
    p_favourite_styles: [],
  });
  if (error) return { error: SAVE_ERR.save };
  revalidatePath("/me");
  redirect("/me?saved=1#profile");
}

const site = () => process.env.NEXT_PUBLIC_SITE_URL ?? "http://localhost:3000";

/** Adds Google or Apple as another way into the same account. */
async function linkProvider(formData: FormData) {
  "use server";
  const supabase = await getSupabase();
  if (!supabase) redirect("/login");
  const provider = appleSignIn && formData.get("provider") === "apple" ? "apple" : "google";
  const { data, error } = await supabase.auth.linkIdentity({ provider, options: { redirectTo: `${site()}/auth/callback?next=/me` } });
  redirect(error || !data?.url ? "/me?link=failed#security" : data.url);
}

async function signOutEverywhere() {
  "use server";
  const supabase = await getSupabase();
  await supabase?.auth.signOut({ scope: "global" });
  redirect("/");
}

/** Deletes the dancer's sign-in and profile. Bookings stay with the studios (user_id is cleared). */
async function deleteAccount(formData: FormData): Promise<{ error: string } | undefined> {
  "use server";
  if (String(formData.get("confirm") ?? "").trim() !== "DELETE") return { error: DEL_ERR.confirm };
  const supabase = await getSupabase();
  const { user, profile } = await getViewer();
  const admin = getAdminSupabase();
  if (!supabase || !user || !admin) return { error: DEL_ERR.failed };
  if (profile?.role !== "user") return { error: DEL_ERR.role };
  await admin.from("bookings").update({ user_id: null }).eq("user_id", user.id);
  const { error } = await admin.auth.admin.deleteUser(user.id);
  if (error) return { error: DEL_ERR.failed };
  await supabase.auth.signOut();
  redirect("/?deleted=1");
}

const SAVE_ERR: Record<string, string> = { name: "Use letters only for your name.", phone: "Enter a 10-digit mobile number (or leave it empty).", age: "Age must be between 5 and 100.", save: "Couldn't save your details. Please try again." };
const DEL_ERR: Record<string, string> = { confirm: "Type DELETE to confirm.", failed: "Couldn't delete the account. Try again or contact us.", role: "Studio and admin accounts are removed by the cueD team." };

type MyBooking = { id: string; ticket_code: string | null; checked_in_at: string | null; amount_inr: number; fee_inr: number; status: string; created_at: string; workshop: { id: string; title: string; choreographer_name: string; starts_at: string; duration_minutes: number; studio: { name: string } } };

export default async function MePage({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const sp = await searchParams;
  const { user, profile } = await getViewer();
  if (!user) redirect("/login?next=/me");
  // Studio accounts manage everything on /studio; the dancer profile (and its extra sign-in methods) isn't for them.
  if (profile?.role === "studio") redirect("/studio");
  const supabase = (await getSupabase())!;
  const { data } = await supabase
    .from("bookings")
    .select("id, ticket_code, checked_in_at, amount_inr, fee_inr, status, created_at, workshop:workshops!inner(id, title, choreographer_name, starts_at, duration_minutes, studio:studios(name))")
    .eq("user_id", user.id)
    .in("status", ["paid", "test"])
    .order("created_at", { ascending: false });
  const bookings = (data ?? []) as unknown as MyBooking[];
  const now = Date.now();
  const upcoming = bookings.filter((b) => Date.parse(b.workshop.starts_at) >= now);
  const past = bookings.filter((b) => Date.parse(b.workshop.starts_at) < now);
  const name = profile?.full_name || user.email?.split("@")[0] || "Dancer";
  const artistStatus = profile?.role === "user" ? (await getMyArtist(user.id))?.artist.status ?? null : null;
  const providers = new Set((user.identities ?? []).map((i) => i.provider));

  const row = (b: MyBooking) => (
    <tr key={b.id}>
      <td>{fmtDay(istDay(b.workshop.starts_at))}<span className="sub">{fmtRange(b.workshop.starts_at, b.workshop.duration_minutes)}</span></td>
      <td><span className="swatch" style={{ background: gradient(b.workshop.choreographer_name) }} /><b>{b.workshop.choreographer_name}</b><span className="sub">{b.workshop.title} · {b.workshop.studio.name}</span></td>
      <td>{(() => { const ps = payStatus({ status: b.status, amount_inr: b.amount_inr + (b.fee_inr ?? 0) }, testBookingsAllowed); return ps.label === "Free" ? <span className="pill live">Free</span> : <>₹{(b.amount_inr + (b.fee_inr ?? 0)).toLocaleString("en-IN")} <span className={`pill ${ps.tone}`}>{ps.label}</span></>; })()}</td>
      <td>{b.ticket_code ? <Link className="btn ghost" href={`/t/${b.ticket_code}`}>Ticket</Link> : null}{b.checked_in_at && <span className="sub">Checked in</span>}</td>
    </tr>
  );

  return (
    <>
      <section className="stage"><div className="wrap hero small"><h1>Hey, <span>{name.split(" ")[0]}</span></h1></div></section>
      <main className="wrap">
        <div className="dashhead">
          <h1>
            {profile?.avatar_url
              ? // A 44px Google/Apple profile photo: next/image would need every provider's image host configured, for no real gain.
                // eslint-disable-next-line @next/next/no-img-element
                <img className="avatar" src={profile.avatar_url} alt="" width={44} height={44} style={{ width: 44, height: 44 }} />
              : <span className="mono" style={{ background: gradient(name) }}>{initials(name)}</span>}
            {name}
          </h1>
          <div className="row">
            <form action="/auth/signout" method="post"><button className="btn ghost" type="submit">Sign out</button></form>
          </div>
        </div>
        {profile?.role === "user" && (
          <p className="fine" style={{ marginTop: 10 }}>
            {artistStatus === "approved" ? <Link className="btn ghost sm" href="/artist">Open your artist dashboard</Link>
              : artistStatus === "suspended" ? null
              : <>Are you an artist? <Link href="/artist/apply">Apply here</Link></>}
          </p>
        )}
        <div className="tiles">
          <div className="tile"><b>{upcoming.length}</b><span>upcoming</span></div>
          <div className="tile"><b>{past.length}</b><span>danced</span></div>
          <div className="tile"><b>{new Set(bookings.map((b) => b.workshop.choreographer_name)).size}</b><span>artists</span></div>
        </div>

        <div className="sechead" style={{ marginTop: 28 }}><h2>My workshops</h2></div>
        <div className="tablewrap" style={{ marginTop: 0 }}>
          <table>
            <thead><tr><th>When</th><th>Workshop</th><th>Paid</th><th>Ticket</th></tr></thead>
            <tbody>
              {upcoming.map(row)}
              {past.length > 0 && <tr><td colSpan={4} className="sub">Past</td></tr>}
              {past.map(row)}
              {bookings.length === 0 && <tr><td colSpan={4} className="sub">No bookings yet. <Link href="/">Find your first workshop</Link></td></tr>}
            </tbody>
          </table>
        </div>

        <div className="sechead" style={{ marginTop: 28 }} id="profile"><h2>Profile</h2>{sp.saved && <span className="ok">Saved</span>}</div>
        <KeepForm action={saveProfile} className="panel grid" errorClassName="err w4">
          <label className="field w2">Name<input id="full_name" name="full_name" defaultValue={profile?.full_name ?? ""} autoComplete="name" /></label>
          <label className="field">Phone<input id="phone" name="phone" type="tel" inputMode="tel" placeholder="10-digit mobile" defaultValue={profile?.phone ?? ""} autoComplete="tel" /></label>
          <label className="field">Age<input id="age" name="age" type="number" min="5" max="100" defaultValue={profile?.age ?? ""} /></label>
          <div className="row w4"><PendingButton>Save profile</PendingButton></div>
        </KeepForm>

        <div className="sechead" style={{ marginTop: 28 }} id="security"><h2>Sign-in and security</h2>{sp.link === "failed" && <span className="err">Couldn&apos;t connect that account</span>}</div>
        <div className="mapwrap" style={{ marginTop: 0 }}>
          <div className="panel sheet-form">
            <h2 className="formhead">Ways to sign in</h2>
            {[["google", "Google"], ...(appleSignIn ? [["apple", "Apple"]] : []), ["email", "Email code"], ["phone", "Phone code"]].map(([k, label]) => (
              <div key={k} className="row" style={{ justifyContent: "space-between" }}>
                <span>{label}{k === "email" && user.email ? <span className="sub">{user.email}</span> : k === "phone" && user.phone ? <span className="sub">+{user.phone}</span> : null}</span>
                {providers.has(k) ? <span className="pill live">Connected</span>
                  : k === "google" || k === "apple" ? <form action={linkProvider}><input type="hidden" name="provider" value={k} /><button className="btn ghost" type="submit">Connect</button></form>
                  : <span className="fine">Via sign-in page</span>}
              </div>
            ))}
            
          </div>
          <div className="panel sheet-form">
            <h2 className="formhead">Account</h2>
            <form action={signOutEverywhere}><button className="btn ghost" type="submit">Sign out of all devices</button></form>
            <KeepForm action={deleteAccount} className="sheet-form">
              <p className="fine">Past bookings stay with the studios.</p>
              <label className="field">Type DELETE to confirm<input name="confirm" autoComplete="off" /></label>
              <div><PendingButton className="btn ghost" pendingText="Deleting…">Delete my account</PendingButton></div>
            </KeepForm>
          </div>
        </div>
      </main>
    </>
  );
}
