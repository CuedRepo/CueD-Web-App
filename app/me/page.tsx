import Link from "next/link";
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { getSupabase, getViewer } from "@/lib/supabase";
import { fmtDay, fmtRange, istDay } from "@/lib/format";
import { gradient, initials } from "@/lib/styles";
import { getAdminSupabase } from "@/lib/admin";

export const dynamic = "force-dynamic";
export const metadata = { title: "My profile · Dancers WKND" };
const STYLES = ["Hip-hop", "Heels", "Contemporary", "Bollywood", "Commercial", "Popping", "Locking", "Krump", "Dancehall", "Semi-classical"];

async function saveProfile(formData: FormData) {
  "use server";
  const supabase = await getSupabase();
  if (!supabase) redirect("/login");
  const s = (k: string) => String(formData.get(k) ?? "").trim();
  const age = Number(s("age"));
  await supabase.rpc("update_my_profile", {
    p_full_name: s("full_name") || null,
    p_phone: s("phone").replace(/[^\d+]/g, "") || null,
    p_age: Number.isInteger(age) && age >= 5 && age <= 100 ? age : null,
    p_favourite_styles: formData.getAll("styles").map(String).filter((x) => STYLES.includes(x)),
  });
  revalidatePath("/me");
  redirect("/me?saved=1");
}

const site = () => process.env.NEXT_PUBLIC_SITE_URL ?? "http://localhost:3000";

/** Adds Google or Apple as another way into the same account. */
async function linkProvider(formData: FormData) {
  "use server";
  const supabase = await getSupabase();
  if (!supabase) redirect("/login");
  const provider = formData.get("provider") === "apple" ? "apple" : "google";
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
async function deleteAccount(formData: FormData) {
  "use server";
  if (String(formData.get("confirm") ?? "").trim() !== "DELETE") redirect("/me?del=confirm#security");
  const supabase = await getSupabase();
  const { user, profile } = await getViewer();
  const admin = getAdminSupabase();
  if (!supabase || !user || !admin) redirect("/me?del=failed#security");
  if (profile?.role !== "dancer") redirect("/me?del=role#security");
  await admin.from("bookings").update({ user_id: null }).eq("user_id", user.id);
  const { error } = await admin.auth.admin.deleteUser(user.id);
  if (error) redirect("/me?del=failed#security");
  await supabase.auth.signOut();
  redirect("/?deleted=1");
}

const DEL_ERR: Record<string, string> = { confirm: "Type DELETE to confirm. Just making sure.", failed: "Couldn't delete the account. Try again or contact us.", role: "Studio and admin accounts are removed by the Dancers WKND team." };

type MyBooking = { id: string; amount_inr: number; fee_inr: number; status: string; created_at: string; workshop: { id: string; title: string; choreographer_name: string; style: string; starts_at: string; duration_minutes: number; studio: { name: string } } };

export default async function MePage({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const sp = await searchParams;
  const { user, profile } = await getViewer();
  if (!user) redirect("/login?next=/me");
  const supabase = (await getSupabase())!;
  const { data } = await supabase
    .from("bookings")
    .select("id, amount_inr, fee_inr, status, created_at, workshop:workshops!inner(id, title, choreographer_name, style, starts_at, duration_minutes, studio:studios(name))")
    .eq("user_id", user.id)
    .in("status", ["paid", "test"])
    .order("created_at", { ascending: false });
  const bookings = (data ?? []) as unknown as MyBooking[];
  const now = Date.now();
  const upcoming = bookings.filter((b) => Date.parse(b.workshop.starts_at) >= now);
  const past = bookings.filter((b) => Date.parse(b.workshop.starts_at) < now);
  const name = profile?.full_name || user.email?.split("@")[0] || "Dancer";
  const providers = new Set((user.identities ?? []).map((i) => i.provider));

  const row = (b: MyBooking) => (
    <tr key={b.id}>
      <td>{fmtDay(istDay(b.workshop.starts_at))}<span className="sub">{fmtRange(b.workshop.starts_at, b.workshop.duration_minutes)}</span></td>
      <td><span className="swatch" style={{ background: gradient(b.workshop.style) }} /><b>{b.workshop.choreographer_name}</b><span className="sub">{b.workshop.title} · {b.workshop.studio.name}</span></td>
      <td>₹{(b.amount_inr + (b.fee_inr ?? 0)).toLocaleString("en-IN")} {b.status === "test" ? <span className="pill off">Test</span> : <span className="pill live">Paid</span>}</td>
    </tr>
  );

  return (
    <>
      <section className="stage"><div className="wrap hero small"><h1>Hey <span>{name.split(" ")[0]}</span>, it&apos;s your era</h1></div></section>
      <main className="wrap">
        <div className="dashhead">
          <h1>
            {profile?.avatar_url
              ? <img className="avatar" src={profile.avatar_url} alt="" width={44} height={44} style={{ width: 44, height: 44 }} />
              : <span className="mono" style={{ background: gradient(name) }}>{initials(name)}</span>}
            {name}
          </h1>
          <div className="row">
            {profile?.role === "studio" && <Link className="btn ghost" href="/studio">Studio dashboard</Link>}
            <Link className="btn ghost" href="/auth/signout">Log out</Link>
          </div>
        </div>
        <div className="tiles">
          <div className="tile"><b>{upcoming.length}</b><span>coming up</span></div>
          <div className="tile"><b>{past.length}</b><span>already ate</span></div>
          <div className="tile"><b>{new Set(bookings.map((b) => b.workshop.choreographer_name)).size}</b><span>artists learned from</span></div>
        </div>

        <div className="sechead" style={{ marginTop: 28 }}><h2>My workshops</h2></div>
        <div className="tablewrap" style={{ marginTop: 0 }}>
          <table>
            <thead><tr><th>When</th><th>Workshop</th><th>Paid</th></tr></thead>
            <tbody>
              {upcoming.map(row)}
              {past.length > 0 && <tr><td colSpan={3} className="sub">Past</td></tr>}
              {past.map(row)}
              {bookings.length === 0 && <tr><td colSpan={3} className="sub">No bookings yet, it&apos;s giving empty. <Link href="/">Find a workshop</Link></td></tr>}
            </tbody>
          </table>
        </div>

        <div className="sechead" style={{ marginTop: 28 }}><h2>Profile</h2>{sp.saved && <span className="ok">Saved ✓</span>}</div>
        <form action={saveProfile} className="panel grid">
          <label className="field w2">Name<input id="full_name" name="full_name" defaultValue={profile?.full_name ?? ""} autoComplete="name" /></label>
          <label className="field">Phone<input id="phone" name="phone" type="tel" defaultValue={profile?.phone ?? ""} autoComplete="tel" /></label>
          <label className="field">Age<input id="age" name="age" type="number" min="5" max="100" defaultValue={profile?.age ?? ""} /></label>
          <div className="field w4">Favourite styles
            <div className="chips-wrap">
              {STYLES.map((s) => (
                <label key={s}><input type="checkbox" name="styles" value={s} defaultChecked={profile?.favourite_styles?.includes(s)} />{s}</label>
              ))}
            </div>
          </div>
          <div className="row w4"><button className="btn" type="submit">Save profile</button><span className="fine">We&apos;ll auto-fill these when you book. Less typing, more dancing.</span></div>
        </form>

        <div className="sechead" style={{ marginTop: 28 }} id="security"><h2>Log-in and security</h2>{sp.link === "failed" && <span className="err">Couldn&apos;t connect that account, try again</span>}</div>
        <div className="mapwrap" style={{ marginTop: 0 }}>
          <div className="panel sheet-form">
            <h2 className="formhead">Ways to log in</h2>
            {[["google", "Google"], ["apple", "Apple"], ["email", "Email code"], ["phone", "Phone code"]].map(([k, label]) => (
              <div key={k} className="row" style={{ justifyContent: "space-between" }}>
                <span>{label}{k === "email" && user.email ? <span className="sub">{user.email}</span> : k === "phone" && user.phone ? <span className="sub">+{user.phone}</span> : null}</span>
                {providers.has(k) ? <span className="pill live">Connected</span>
                  : k === "google" || k === "apple" ? <form action={linkProvider}><input type="hidden" name="provider" value={k} /><button className="btn ghost" type="submit">Connect</button></form>
                  : <span className="fine">Add it on the log-in page</span>}
              </div>
            ))}
            <p className="fine">Connect more than one so you never get locked out.</p>
          </div>
          <div className="panel sheet-form">
            <h2 className="formhead">Account</h2>
            <form action={signOutEverywhere}><button className="btn ghost" type="submit">Log out everywhere</button></form>
            <form action={deleteAccount} className="sheet-form">
              <p className="fine">Delete your account and profile for good. Your past bookings stay with the studios.</p>
              {sp.del && <p className="err" role="alert">{DEL_ERR[sp.del] ?? DEL_ERR.failed}</p>}
              <label className="field">Type DELETE to confirm<input name="confirm" autoComplete="off" /></label>
              <div><button className="btn ghost" type="submit">Delete my account</button></div>
            </form>
          </div>
        </div>
      </main>
    </>
  );
}
