import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { getSupabase, getViewer } from "@/lib/supabase";
import { getAllWorkshopsForAdmin, getStudioPhotos, getTeachers, getUpcomingWorkshops } from "@/lib/data";
import { removeArtistPhoto, saveArtistBio, saveArtistPhoto } from "./artist-photo-actions";
import { cardImage } from "@/lib/studio-profile";
import { nameKey } from "@/lib/artist-photos";
import { GalleryEditor } from "@/components/GalleryEditor";
import { normalizeProfile } from "@/lib/studio-profile";
import { StudioProfileFields } from "@/components/StudioProfileFields";
import { TeachersEditor } from "@/components/TeachersEditor";
import { fmtDay, istDay, workshopLine } from "@/lib/format";
import { gradient } from "@/lib/styles";
import { getDancerAccounts, getOverview } from "@/lib/admin-stats";
import Link from "next/link";
import { getAdminSupabase } from "@/lib/admin";
import { testBookingsAllowed } from "@/lib/bookings";
import { payStatus } from "@/lib/pay-status";
import { normalizePolicy } from "@/lib/policy";
import { parseCouponForm } from "@/lib/coupon-input";
import { couponStatus, offerText } from "@/lib/coupons";
import { PolicyEditor } from "@/components/PolicyEditor";
import { StatusPill } from "@/components/StatusPill";
import { getStudiosForAdmin, parseLocation, setStudioLogin, slugify } from "@/lib/admin-studios";
import { getArtistsForAdmin, likelyDuplicates } from "@/lib/artists";
import { searchArtists } from "@/lib/artist-core";
import { initials } from "@/lib/styles";
import { approveArtist, mergeArtists, rejectArtist, saveArtist, setArtistSuspended } from "./artist-actions";
import { getApplicationsForAdmin } from "@/lib/artist-accounts";
import { listRequestsForAdmin } from "@/lib/requests-server";
import { getArtistVenueCounts } from "@/lib/artist-dashboard-server";
import { STATUS_LABEL, type RequestStatus } from "@/lib/requests";
import { PendingButton } from "@/components/PendingButton";
import { KeepForm } from "@/components/KeepForm";
import { importDanceInn, importDna, importGoodMove, importManifest, importRtribe, importVins, recentImportRuns, type ImportResult } from "@/lib/import-runner";
import { focusPosters } from "@/lib/poster-focus-run";
import { alertStats, sendDigest } from "@/lib/alerts-server";
import { phoneSignInOn, setPhoneSignIn, siteSettingsReady } from "@/lib/site-settings";
import { ADMIN_TABS, adminTab, type AdminTab } from "@/lib/admin-tabs";
import { AdminTabs } from "@/components/AdminTabs";
import { getLinkStats } from "@/lib/link-stats";
import { linkFor } from "@/lib/link-source";
import { AboutEditor } from "@/components/AboutEditor";
import { getAbout } from "@/lib/about-server";
import { YouTubeFinder } from "@/components/YouTubeFinder";

/** A tab that isn't open skips its query: same type, empty value. */
const skip = <T,>(v: T): Promise<T> => Promise.resolve(v);
const inr = (n: number) => `₹${n.toLocaleString("en-IN")}`;
const pct = (a: number, b: number) => (b ? Math.round((a / b) * 100) : 0);
const SRC: Record<string, string> = { web: "Website", android: "Android app", ios: "iOS app" };
const IMPORT_NAMES: Record<string, string> = { vins: "Vins Dance Co", danceinn: "Dance Inn", rtribe: "Rtribe", dna: "DNA", goodmove: "Good Move", manifest: "Manifest" };
const VIA: Record<string, string> = { google: "Google", apple: "Apple", email: "Email code", phone: "Phone code" };

export const dynamic = "force-dynamic";
export const metadata = { title: "Admin · cueD" };
// "Run … import now" reads about 10-20 pages, under a second apart.
export const maxDuration = 60;

async function setStatus(formData: FormData) {
  "use server";
  const { profile } = await getViewer();
  if (profile?.role !== "admin") redirect("/login?as=admin");
  // Service-role client, like the studio actions: the admin check is done above. With the signed-in
  // client, row security could reject the update without an error, so Show/Hide did nothing.
  const db = getAdminSupabase() ?? (await getSupabase());
  if (!db) redirect("/admin?listing=failed#listings");
  const status = formData.get("status") === "approved" ? "approved" : "rejected";
  const { data, error } = await db.from("workshops").update({ status }).eq("id", String(formData.get("id"))).select("id");
  revalidatePath("/admin");
  revalidatePath("/");
  if (error || !data?.length) redirect("/admin?listing=failed#listings");
}

/** After a "Run … import now": find the faces on new posters with the time left, refresh the pages, show the result. */
async function finishImport(r: ImportResult, studioPath: string, started: number): Promise<never> {
  const f = r.ok ? await focusPosters(started + 52_000) : null;
  revalidatePath("/");
  revalidatePath(studioPath);
  revalidatePath("/admin");
  const faces = f && !f.error ? `&faces=${f.looked}.${f.faces}.${f.left}` : "";
  redirect(r.ok ? `/admin?imp=${r.created}.${r.updated}.${r.hidden}${faces}#imports` : `/admin?imp_err=${encodeURIComponent(r.error ?? "failed")}#imports`);
}

/** Admin → Sign-in options: turns SMS sign-in on the login page on or off. */
async function togglePhoneSignIn(formData: FormData) {
  "use server";
  const { user, profile } = await getViewer();
  if (!user || profile?.role !== "admin") redirect("/login?as=admin");
  const on = formData.get("on") === "1";
  const saved = await setPhoneSignIn(on, user.id);
  revalidatePath("/admin");
  revalidatePath("/login");
  redirect(saved ? `/admin?tab=settings&phone=${on ? "on" : "off"}` : "/admin?tab=settings&phone=failed");
}

/** "Send today's alert digest now": the same run as the 8 am cron. Only workshops added since the last digest go out. */
async function runAlertDigest() {
  "use server";
  const { profile } = await getViewer();
  if (profile?.role !== "admin") redirect("/login?as=admin");
  const r = await sendDigest();
  revalidatePath("/admin");
  redirect(r.ok ? `/admin?digest=${r.workshops}.${r.sent}#alerts` : `/admin?digest_err=${encodeURIComponent(r.error ?? "failed")}#alerts`);
}

async function runVinsImport() {
  "use server";
  const started = Date.now();
  const { profile } = await getViewer();
  if (profile?.role !== "admin") redirect("/login?as=admin");
  await finishImport(await importVins(), "/studios/vins-dance-co", started);
}

async function runDanceInnImport() {
  "use server";
  const started = Date.now();
  const { profile } = await getViewer();
  if (profile?.role !== "admin") redirect("/login?as=admin");
  await finishImport(await importDanceInn(), "/studios/dance-inn", started);
}

async function runRtribeImport() {
  "use server";
  const started = Date.now();
  const { profile } = await getViewer();
  if (profile?.role !== "admin") redirect("/login?as=admin");
  await finishImport(await importRtribe(), "/studios/rtribe", started);
}

async function runDnaImport() {
  "use server";
  const started = Date.now();
  const { profile } = await getViewer();
  if (profile?.role !== "admin") redirect("/login?as=admin");
  await finishImport(await importDna(), "/studios/dna", started);
}

async function runGoodMoveImport() {
  "use server";
  const started = Date.now();
  const { profile } = await getViewer();
  if (profile?.role !== "admin") redirect("/login?as=admin");
  await finishImport(await importGoodMove(), "/studios/good-move", started);
}

async function runManifestImport() {
  "use server";
  const started = Date.now();
  const { profile } = await getViewer();
  if (profile?.role !== "admin") redirect("/login?as=admin");
  await finishImport(await importManifest(), "/studios/manifest", started);
}

/** Admin → Imports → "Run all imports now": every studio at once (each reads a different site, so in parallel). */
async function runAllImports() {
  "use server";
  const started = Date.now();
  const { profile } = await getViewer();
  if (profile?.role !== "admin") redirect("/login?as=admin");
  const names = ["Vins", "Dance Inn", "Rtribe", "DNA", "Good Move", "Manifest"];
  const runs = await Promise.all([importVins(), importDanceInn(), importRtribe(), importDna(), importGoodMove(), importManifest()]);
  const total = runs.reduce((t, r) => ({ created: t.created + r.created, updated: t.updated + r.updated, hidden: t.hidden + r.hidden }), { created: 0, updated: 0, hidden: 0 });
  const failed = runs.map((r, i) => (r.ok ? null : `${names[i]}: ${r.error ?? "failed"}`)).filter(Boolean).join("; ");
  const f = await focusPosters(started + 52_000);
  revalidatePath("/", "layout");
  const faces = f && !f.error ? `&faces=${f.looked}.${f.faces}.${f.left}` : "";
  redirect(`/admin?imp=${total.created}.${total.updated}.${total.hidden}${faces}${failed ? `&imp_err=${encodeURIComponent(failed)}` : ""}#imports`);
}

/** Looks for faces on every upcoming poster not looked at yet (any studio, uploaded or imported). */
async function runPosterFaces() {
  "use server";
  const started = Date.now();
  const { profile } = await getViewer();
  if (profile?.role !== "admin") redirect("/login?as=admin");
  const f = await focusPosters(started + 52_000);
  revalidatePath("/", "layout");
  redirect(f.error ? `/admin?imp_err=${encodeURIComponent(f.error)}#imports` : `/admin?faces=${f.looked}.${f.faces}.${f.left}#imports`);
}

async function signOutEverywhere() {
  "use server";
  const supabase = await getSupabase();
  await supabase?.auth.signOut({ scope: "global" });
  redirect("/login?as=admin");
}

/** Adds a studio, or saves one's details (including the private booking email and payout account). */
/** Admin: create a coupon for any studio (all of that studio's workshops). */
async function adminCreateCoupon(formData: FormData): Promise<{ error: string } | undefined> {
  "use server";
  const supabase = await getSupabase();
  const { user, profile } = await getViewer();
  if (!supabase || profile?.role !== "admin") redirect("/login?as=admin");
  const studioId = String(formData.get("studio_id") ?? "");
  formData.set("scope", "all");
  const parsed = parseCouponForm(formData, []);
  if (!studioId) return { error: "Pick a studio." };
  if (!parsed.ok) return { error: parsed.error };
  const { error } = await supabase.from("coupons").insert({ ...parsed.row, studio_id: studioId, created_by: user?.id ?? null });
  revalidatePath("/admin");
  if (error) return { error: error.code === "23505" ? "That studio already has a code with that name." : "Couldn't save the code." };
  redirect("/admin?coupon=added#coupons");
}

/** Admin: pause or resume any coupon. */
async function adminToggleCoupon(formData: FormData) {
  "use server";
  const supabase = await getSupabase();
  const { profile } = await getViewer();
  if (!supabase || profile?.role !== "admin") redirect("/login?as=admin");
  const active = formData.get("op") === "resume";
  await supabase.from("coupons").update({ active }).eq("id", String(formData.get("id") ?? ""));
  revalidatePath("/admin");
  redirect(`/admin?coupon=${active ? "resumed" : "paused"}#coupons`);
}

/** Problems come back as { error } and show in the form (KeepForm), keeping what was typed. */
async function saveStudio(formData: FormData): Promise<{ error: string } | undefined> {
  "use server";
  const { profile } = await getViewer();
  const db = getAdminSupabase();
  if (profile?.role !== "admin") redirect("/login?as=admin");
  if (!db) return { error: STUDIO_MSG.config };
  const s = (k: string) => String(formData.get(k) ?? "").trim();
  const id = s("id");
  const name = s("name").slice(0, 80);
  if (!name) return { error: STUDIO_MSG.name };
  const loc = s("location") ? parseLocation(s("location")) : null;
  if (s("location") && !loc) return { error: STUDIO_MSG.location };
  const email = s("notify_email").toLowerCase();
  if (email && !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) return { error: STUDIO_MSG.email };
  const website = s("website");
  const fields = {
    name, area: s("area") || null, address: s("address") || null, lat: loc?.lat ?? null, lng: loc?.lng ?? null,
    instagram: s("instagram").replace(/^@/, "").replace(/^https?:\/\/(www\.)?instagram\.com\//, "").replace(/\/.*$/, "") || null,
    website: /^https?:\/\/\S+$/.test(website) ? website : null,
    notify_email: email || null, payout_account_id: s("payout_account_id") || null,
    ...normalizePolicy(formData.get("refund_policy_preset"), formData.get("refund_policy")),
  };
  // Profile fields are only on the edit form; adding a studio leaves them empty.
  let profileFields = {};
  if (id) {
    const p = normalizeProfile((k) => (k === "facilities" ? formData.getAll(k) : formData.get(k)));
    const { data: cur } = await db.from("studios").select("google_rating, google_review_count, rating_updated_at").eq("id", id).maybeSingle();
    const changed = cur?.google_rating == null ? p.google_rating != null : Number(cur.google_rating) !== p.google_rating || cur.google_review_count !== p.google_review_count;
    profileFields = { ...p, rating_updated_at: p.google_rating == null ? null : changed ? istDay(new Date()) : cur?.rating_updated_at ?? null };
  }
  // Adding a studio can also create its login in the same step.
  const loginEmail = id ? "" : s("login_email").toLowerCase();
  if (loginEmail && !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(loginEmail)) return { error: STUDIO_MSG["login-email"] };
  const { data: saved, error } = id
    ? await db.from("studios").update({ ...fields, ...profileFields }).eq("id", id).select("id").maybeSingle()
    : await db.from("studios").insert({ ...fields, slug: slugify(name) || `studio-${Date.now()}`, city_id: "bengaluru" }).select("id").maybeSingle();
  revalidatePath("/");
  revalidatePath("/studios");
  if (error) return { error: error.code === "23505" ? STUDIO_MSG.dupe : STUDIO_MSG.failed };
  if (loginEmail && saved) {
    const r = await setStudioLogin(saved.id as string, loginEmail);
    // The studio is added either way; a login problem is reported so it can be retried from the studio's row.
    redirect(r.ok ? `/admin?studio=added&login=${encodeURIComponent(r.name)}#studios` : `/admin?studio=login-${r.error}#studios`);
  }
  redirect(`/admin?studio=${id ? "saved" : "added"}#studios`);
}

async function studioLogin(formData: FormData): Promise<{ error: string } | undefined> {
  "use server";
  const { profile } = await getViewer();
  if (profile?.role !== "admin") redirect("/login?as=admin");
  const r = await setStudioLogin(String(formData.get("id") ?? ""), String(formData.get("login_email") ?? ""));
  if (!r.ok) return { error: STUDIO_MSG[`login-${r.error}`] ?? STUDIO_MSG["login-failed"] };
  redirect(`/admin?login=${encodeURIComponent(r.name)}#studios`);
}

const ARTIST_MSG: Record<string, string> = {
  saved: "Artist saved. Their workshops show the new details.", suspended: "Artist suspended: hidden from pickers and search. Their workshops keep the name.",
  restored: "Artist is back in pickers and search.", merged: "Merged. Workshops and details now sit on one record.",
  approved: "Approved. The artist can sign in to their dashboard now, and we've emailed them.", rejected: "Rejected. We've emailed the artist your note.",
  "app-failed": "Couldn't do that.",
  name: "Give the artist a name.", instagram: "That doesn't look like an Instagram handle.", email: "That email doesn't look right.",
  "dupe-ig": "Another artist already has that Instagram handle. Merge the two instead.", failed: "Couldn't save that. Try again.",
  "contacts-failed": "Saved the name and handle, but not the contact details. Check the phone and WhatsApp numbers.",
  "merge-confirm": "Tick the box to confirm they're the same person.", "merge-pick": "Enter two different cueD IDs.",
  "merge-missing": "One of those cueD IDs isn't on cueD.", "merge-failed": "Couldn't merge.", missing: "Artist not found.",
  config: "Add SUPABASE_SERVICE_ROLE_KEY in Vercel to manage artists.",
};
const ARTIST_STATUS: Record<string, [string, string]> = { approved: ["On cueD", "live"], listed: ["Listed", "off"], suspended: ["Suspended", "off"] };

const STUDIO_MSG: Record<string, string> = {
  saved: "Studio saved.", added: "Studio added. It shows on the site straight away.",
  name: "Give the studio a name.", location: "Map pin should look like 12.9352, 77.6245, or be a Google Maps link with the pin in it.",
  email: "That booking email doesn't look right.", dupe: "A studio with that name already exists.", failed: "Couldn't save the studio. Try again.",
  config: "Add SUPABASE_SERVICE_ROLE_KEY in Vercel to manage studios.",
  "login-email": "Enter a valid login email.", "login-taken": "That email already has a cueD account (user, admin or another studio). Use a different email.",
  "login-failed": "Couldn't set up the login. Try again.", "login-missing": "Studio not found.", "login-config": "Add SUPABASE_SERVICE_ROLE_KEY in Vercel to create logins.",
};

export default async function AdminPage({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const sp = await searchParams;
  const { profile } = await getViewer();
  if (profile?.role !== "admin") redirect("/login?as=admin");
  // One tab at a time (/admin?tab=…), and each tab loads only its own data.
  const tab = adminTab(sp);
  const on = (t: AdminTab) => tab === t;
  const [all, o, dancers, studioRows] = await Promise.all([
    on("listings") || on("videos") ? getAllWorkshopsForAdmin() : skip([] as Awaited<ReturnType<typeof getAllWorkshopsForAdmin>>),
    on("overview") ? getOverview() : skip(null),
    on("users") ? getDancerAccounts() : skip(null),
    getStudiosForAdmin(),
  ]);
  // Workshop requests (read-only), filtered by status and studio.
  const rqs = (["pending", "accepted", "declined", "withdrawn", "expired"] as const).includes(sp.rqs as RequestStatus) ? (sp.rqs as RequestStatus) : "";
  const rqStudio = /^[0-9a-f-]{36}$/i.test(sp.rqstudio ?? "") ? sp.rqstudio! : "";
  const [allTeachers, allPhotos, allArtists, apps, requests, phase1] = await Promise.all([
    on("studios") ? getTeachers() : skip([] as Awaited<ReturnType<typeof getTeachers>>),
    on("studios") ? getStudioPhotos() : skip([] as Awaited<ReturnType<typeof getStudioPhotos>>),
    on("artists") ? getArtistsForAdmin() : skip([] as Awaited<ReturnType<typeof getArtistsForAdmin>>),
    getApplicationsForAdmin(), // the Artists tab's badge
    on("requests") ? listRequestsForAdmin({ status: rqs, studioId: rqStudio }) : skip([] as Awaited<ReturnType<typeof listRequestsForAdmin>>),
    getArtistVenueCounts(), // Overview tiles and the Requests tab's badge
  ]);
  // Artists: search (name, @handle or cueD ID) and a status filter; most workshops first when not searching.
  const aq = (sp.aq ?? "").trim();
  const ast = ["listed", "approved", "suspended"].includes(sp.ast ?? "") ? sp.ast! : "";
  const byStatus = allArtists.filter((a) => !ast || a.status === ast);
  // searchArtists leaves out suspended artists, so search them as listed when that's the filter.
  const searchable = byStatus.map((a) => (a.status === "suspended" ? { ...a, status: "listed" as const } : a));
  const shownArtists = (aq
    ? searchArtists(searchable, aq, 200).map((x) => byStatus.find((a) => a.id === x.id)!)
    : [...byStatus].sort((a, b) => b.workshops - a.workshops || a.name.localeCompare(b.name))).slice(0, 200);
  // Likely duplicates: the record to keep first (one with a login, then the most workshops).
  const dupes = likelyDuplicates(allArtists.filter((a) => a.status !== "suspended"))
    .map((g) => [...g].sort((a, b) => (b.user_id ? 1 : 0) - (a.user_id ? 1 : 0) || b.workshops - a.workshops));
  // Every coupon across studios, with confirmed uses and total discount given.
  const adminDb = getAdminSupabase();
  const [{ data: couponData }, { data: redemptionData }] = adminDb && on("coupons")
    ? await Promise.all([
        adminDb.from("coupons").select("id, studio_id, code, kind, value, max_discount_inr, min_order_inr, valid_from, valid_until, max_uses, active, created_at").order("created_at", { ascending: false }),
        adminDb.from("coupon_redemptions").select("coupon_id, discount_inr"),
      ])
    : [{ data: [] }, { data: [] }];
  const allCoupons = (couponData ?? []) as { id: string; studio_id: string; code: string; kind: string; value: number; max_discount_inr: number | null; min_order_inr: number | null; valid_from: string | null; valid_until: string | null; max_uses: number | null; active: boolean }[];
  const couponUses = new Map<string, { n: number; inr: number }>();
  for (const r of redemptionData ?? []) {
    const u = couponUses.get(r.coupon_id as string) ?? { n: 0, inr: 0 };
    couponUses.set(r.coupon_id as string, { n: u.n + 1, inr: u.inr + (r.discount_inr as number) });
  }
  const studioName = new Map(studioRows.map((st) => [st.id, st.name]));
  // Checked-in dancers per workshop, for the listings table.
  const checkins = new Map<string, number>();
  if (all.length) {
    const { data: ci } = (await getAdminSupabase()?.from("bookings").select("workshop_id").not("checked_in_at", "is", null).in("workshop_id", all.map((w) => w.id))) ?? { data: null };
    for (const r of ci ?? []) checkins.set(r.workshop_id as string, (checkins.get(r.workshop_id as string) ?? 0) + 1);
  }
  const importRuns = on("imports") ? await recentImportRuns() : [];
  // Artists → Artist photos: names on upcoming cards that show no face (no poster, no photo anywhere), and every saved photo.
  const [upcomingForPhotos, { data: savedPhotos }] = on("artists")
    ? await Promise.all([getUpcomingWorkshops().catch(() => []), (adminDb?.from("artist_photos").select("name_key, name, photo_url, source").order("name")) ?? Promise.resolve({ data: null })])
    : [[], { data: null }];
  const faceless = [...new Map(upcomingForPhotos.filter((w) => !cardImage(w)).map((w) => [nameKey(w.choreographer_name), w.choreographer_name])).values()];
  const photoRows = (savedPhotos ?? []) as { name_key: string; name: string; photo_url: string; source: string }[];
  // Artist bios (0046): read with the photos for the Artists tab; empty before that migration runs.
  const bioRows = on("artists") ? ((await getSupabase().then((db) => db?.from("artist_bios").select("name_key, name, bio").order("name").limit(500)))?.data ?? []) as { name_key: string; name: string; bio: string }[] : [];
  const alerts = on("alerts") ? await alertStats() : null;
  const [phoneOn, settingsReady] = on("settings") || on("about") ? await Promise.all([phoneSignInOn(), siteSettingsReady()]) : [false, false];
  const about = on("about") ? await getAbout() : null;
  const links = on("links") ? await getLinkStats(30) : null;
  const tabLabel = ADMIN_TABS.find(([id]) => id === tab)![1];
  const digestDone = (sp.digest ?? "").split(".").map(Number);
  const impDone = (sp.imp ?? "").split(".").map(Number);
  const facesDone = (sp.faces ?? "").split(".").map(Number);
  const maxDay = Math.max(1, ...(o?.last_14_days ?? []).map((d) => d.bookings));
  const maxStudio = Math.max(1, ...(o?.studios ?? []).map((r) => r.revenue_inr));
  return (
    <>
      <section className="stage"><div className="wrap hero small"><h1>{tab === "overview" ? <>Platform <span>overview</span></> : <>Admin · <span>{tabLabel}</span></>}</h1>
        {apps.length > 0 && <a className="adminbadge" href="/admin?tab=artists">{apps.length} artist application{apps.length > 1 ? "s" : ""} waiting</a>}</div></section>
      <main className="wrap">
        <div className="row" style={{ justifyContent: "flex-end", marginTop: 16 }}>
          <form action={signOutEverywhere}><button className="btn ghost" type="submit">Sign out of all devices</button></form>
          <form action="/auth/signout" method="post"><button className="btn ghost" type="submit">Sign out</button></form>
        </div>
        <AdminTabs on={tab} badges={{ artists: apps.length, requests: phase1?.requests.pending ?? 0 }} />
        {on("overview") && (<>
        {!o ? <p className="err" style={{ marginTop: 20 }}>Add SUPABASE_SERVICE_ROLE_KEY to see platform numbers.</p> : (
          <>
            <div className="tiles">
              {([[o.totals.live_workshops, "live workshops"], [o.totals.bookings, "bookings"], [inr(o.totals.booked_value_inr), "booked value"], [inr(o.totals.platform_earnings_inr), `your earnings at ${o.fee_percent}%`], [inr(o.totals.convenience_fees_inr), "convenience fees (cover gateway charges)"], [o.totals.dancers, "dancers"], [o.totals.studios, "studios"]] as [string | number, string][]).map(([v, l]) => <div className="tile" key={l}><b>{v}</b><span>{l}</span></div>)}
            </div>
            {phase1 && (
              <div className="tiles" style={{ marginTop: 10 }}>
                {([[phase1.artists.approved, "artists on cueD"], [phase1.artists.pending_applications, "artist applications waiting"], [phase1.artists.listed, "listed artists (no login)"],
                  [phase1.halls.active, `active halls (${phase1.halls.total} total)`], [phase1.requests.pending, "requests waiting"], [phase1.requests.accepted_this_month, "requests accepted this month"]] as [number, string][])
                  .map(([v, l]) => <div className="tile" key={l}><b>{v}</b><span>{l}</span></div>)}
              </div>
            )}
            {o.totals.test_bookings > 0 && (
              <p className="fine" style={{ marginTop: 10 }} id="test-bookings">
                <b>Test bookings on live: {o.totals.test_bookings}</b> ({inr(o.totals.test_bookings_value_inr)} to collect at studios). No money was taken online, so they&apos;re left out of bookings, booked value and earnings above.
                {testBookingsAllowed ? " Test bookings are on (ALLOW_TEST_BOOKINGS) until online payments go live." : ""}
              </p>
            )}
            <div className="agrid">
              <section className="panel"><div className="sechead"><h2>Bookings by platform</h2><span>{o.totals.bookings} total</span></div>
                {(["web", "android", "ios"] as const).map((k) => <div className="hrow" key={k}><span>{SRC[k]}</span><div className="hbar"><i style={{ width: `${pct(o.by_platform[k], o.totals.bookings)}%` }} /></div><b>{o.by_platform[k]} · {pct(o.by_platform[k], o.totals.bookings)}%</b></div>)}
                <p className="fine">User accounts: {o.totals.dancer_accounts} ({o.signups_by_platform.web} web, {o.signups_by_platform.android} Android, {o.signups_by_platform.ios} iOS).</p>
              </section>
              <section className="panel"><div className="sechead"><h2>Bookings, last 14 days</h2><span>{o.last_14_days.reduce((n, d) => n + d.bookings, 0)} bookings</span></div>
                <div className="cols14" role="img" aria-label="Daily bookings for the last 14 days">
                  {o.last_14_days.map((d, i) => <div className="c" key={d.day} title={`${fmtDay(d.day)}: ${d.bookings} bookings, ${inr(d.value_inr)}`}><i style={{ height: `${Math.max(4, (d.bookings / maxDay) * 100)}%` }} /><span>{i % 2 ? "" : Number(d.day.slice(8))}</span></div>)}
                </div>
              </section>
              <section className="panel"><div className="sechead"><h2>Top studios</h2><span>by revenue</span></div>
                {o.studios.map((r, i) => <div className="hrow" key={r.id}><span>{i + 1}. {r.name}</span><div className="hbar"><i style={{ width: `${pct(r.revenue_inr, maxStudio)}%`, background: gradient(r.name) }} /></div><b>{inr(r.revenue_inr)}</b></div>)}
              </section>
              <section className="panel"><div className="sechead"><h2>Top artists</h2><span>by bookings</span></div>
                {o.top_artists.length ? o.top_artists.map((a) => <div className="hrow" key={a.name}><span>{a.name}</span><b>{a.bookings} · {inr(a.revenue_inr)}</b></div>) : <p className="fine">No paid bookings yet.</p>}
              </section>
            </div>

            <div className="sechead" style={{ marginTop: 28 }}><h2>Studios</h2></div>
            <div className="tablewrap" style={{ marginTop: 0 }}>
              <table>
                <thead><tr><th>Studio</th><th>Live</th><th>Bookings</th><th>Revenue</th><th>Your {o.fee_percent}%</th><th>Avg fill</th><th>Interested</th><th>Payouts</th><th>Login</th></tr></thead>
                <tbody>{o.studios.map((r) => (
                  <tr key={r.id}><td><b>{r.name}</b></td><td>{r.live_workshops}</td><td>{r.bookings}</td><td>{inr(r.revenue_inr)}</td><td>{inr(r.platform_earnings_inr)}</td><td>{r.avg_fill_percent == null ? "–" : `${r.avg_fill_percent}%`}</td><td>{r.interested}</td>
                    <td>{r.payouts_linked ? <span className="pill live">Linked</span> : <span className="pill off">Not set</span>}</td><td>{r.has_login ? <span className="pill live">Set up</span> : <span className="pill off">None</span>}</td></tr>
                ))}</tbody>
              </table>
            </div>

            <div className="sechead" style={{ marginTop: 28 }}><h2>Latest bookings</h2></div>
            <div className="tablewrap" style={{ marginTop: 0 }}>
              <table>
                <thead><tr><th>Dancer</th><th>Workshop</th><th>Studio</th><th>Platform</th><th>Amount</th><th>When</th></tr></thead>
                <tbody>{o.recent_bookings.map((b) => (
                  <tr key={b.id}><td><b>{b.name}</b>{b.age ? <span className="sub">{b.age} yrs</span> : null}</td><td>{b.artist}<span className="sub">{b.workshop}</span></td><td>{b.studio}</td><td>{SRC[b.source] ?? "Website"}</td><td>{b.amount_inr === 0 && b.status !== "test" ? "Free" : inr(b.amount_inr)} {b.status === "test" && <span className={`pill ${payStatus(b, testBookingsAllowed).tone}`}>{payStatus(b, testBookingsAllowed).label}</span>}</td><td>{fmtDay(istDay(b.created_at))}</td></tr>
                ))}
                {o.recent_bookings.length === 0 && <tr><td colSpan={6} className="sub">No bookings yet.</td></tr>}</tbody>
              </table>
            </div>
          </>
        )}

        </>)}

        {on("studios") && (<>
        <div className="sechead" style={{ marginTop: 20 }} id="studios"><h2>Studio setup</h2></div>
        {sp.studio && <p className={["saved", "added"].includes(sp.studio) ? "ok" : "err"} role="status">{STUDIO_MSG[sp.studio] ?? STUDIO_MSG.failed}</p>}
        {sp.teacher && <p className={sp.teacher === "err" || sp.teacher === "name" ? "err" : "ok"} role="status">{{ saved: "Teacher saved.", removed: "Teacher removed.", moved: "Order updated.", name: "Add the teacher's name." }[sp.teacher] ?? "Couldn't save that teacher. Try again."}</p>}
        {sp.login && <p className="ok" role="status">Login ready. Username: <b>{sp.login}</b> · Password: <b>{sp.login}</b>. Ask the studio to change it under My studio → Account &amp; security.</p>}
        <div className="studioadmin">
          {studioRows.map((st) => (
            <details key={st.id} className="panel">
              <summary><b>{st.name}</b>
                <span className="row">
                  {st.lat != null ? <span className="pill live">Pin</span> : <span className="pill off">No pin</span>}
                  {st.payout_account_id ? <span className="pill live">Payouts</span> : <span className="pill off">No payouts</span>}
                  {st.login_email ? <span className="pill live">Login</span> : <span className="pill off">No login</span>}
                </span>
              </summary>
              <KeepForm action={saveStudio} className="grid" style={{ marginTop: 12 }} errorClassName="err w4">
                <input type="hidden" name="id" value={st.id} />
                <label className="field w2">Name<input id={`name-${st.id}`} name="name" required defaultValue={st.name} /></label>
                <label className="field">Area<input id={`area-${st.id}`} name="area" defaultValue={st.area ?? ""} placeholder="Koramangala" /></label>
                <label className="field">Instagram<input id={`ig-${st.id}`} name="instagram" defaultValue={st.instagram ?? ""} placeholder="@studio" /></label>
                <label className="field w2">Address<input id={`addr-${st.id}`} name="address" defaultValue={st.address ?? ""} /></label>
                <label className="field w2">Map pin<input id={`loc-${st.id}`} name="location" defaultValue={st.lat != null ? `${st.lat}, ${st.lng}` : ""} placeholder="Google Maps link or 12.93, 77.62" /></label>
                <label className="field w2">Website<input id={`web-${st.id}`} name="website" type="url" defaultValue={st.website ?? ""} placeholder="https://" /></label>
                <label className="field w2">Email for new bookings<input id={`ne-${st.id}`} name="notify_email" type="email" defaultValue={st.notify_email ?? ""} /></label>
                <label className="field w4">Razorpay linked account ID (payouts)<input id={`pay-${st.id}`} name="payout_account_id" defaultValue={st.payout_account_id ?? ""} placeholder="acc_XXXXXXXXXXXXXX" /></label>
                <PolicyEditor idPrefix={`pol-${st.id}`} preset={st.refund_policy_preset} text={st.refund_policy} />
                <StudioProfileFields s={{ ...st, google_rating: st.google_rating == null ? null : Number(st.google_rating) }} idPrefix={`pf-${st.id}`} />
                <div className="row w4"><PendingButton>Save studio</PendingButton><Link className="btn ghost" href={`/studios/${st.slug}`}>View page</Link></div>
              </KeepForm>
              <KeepForm action={studioLogin} className="row" style={{ marginTop: 14, borderTop: "1px solid var(--line)", paddingTop: 12 }}>
                <input type="hidden" name="id" value={st.id} />
                <label className="field" style={{ flex: "1 1 240px" }}>Login email (gets password-reset links)<input id={`le-${st.id}`} name="login_email" type="email" required defaultValue={st.login_email ?? ""} /></label>
                <button className="btn ghost" type="submit">{st.login_email ? "Reset password to studio name" : "Create login"}</button>
              </KeepForm>
              <div style={{ marginTop: 14, borderTop: "1px solid var(--line)", paddingTop: 12 }}>
                <h3 className="formhead" style={{ margin: "0 0 10px" }}>Teachers</h3>
                <TeachersEditor studioId={st.id} teachers={allTeachers.filter((t) => t.studio_id === st.id)} back="/admin" />
              </div>
              <div style={{ marginTop: 14, borderTop: "1px solid var(--line)", paddingTop: 12 }}>
                <h3 className="formhead" style={{ margin: "0 0 10px" }}>Photos</h3>
                <GalleryEditor studioId={st.id} photos={allPhotos.filter((p) => p.studio_id === st.id)} admin />
              </div>
            </details>
          ))}
          <details className="panel">
            <summary><b>+ Add a studio</b></summary>
            <KeepForm action={saveStudio} className="grid" style={{ marginTop: 12 }} errorClassName="err w4">
              <label className="field w2">Name<input id="new-name" name="name" required /></label>
              <label className="field">Area<input id="new-area" name="area" placeholder="Koramangala" /></label>
              <label className="field">Instagram<input id="new-ig" name="instagram" placeholder="@studio" /></label>
              <label className="field w2">Address<input id="new-addr" name="address" /></label>
              <label className="field w2">Map pin<input id="new-loc" name="location" placeholder="Google Maps link or 12.93, 77.62" /></label>
              <label className="field w4">Login email (optional: creates the studio&apos;s login now; username and starting password are the studio name)<input id="new-login" name="login_email" type="email" /></label>
              <div className="row w4"><PendingButton>Add studio</PendingButton></div>
            </KeepForm>
          </details>
        </div>

        </>)}

        {on("artists") && (<>
        <div className="sechead" style={{ marginTop: 20 }} id="artists"><h2>Artists</h2><span>{allArtists.filter((a) => a.status === "approved").length} on cueD · {allArtists.filter((a) => a.status === "listed").length} listed · {allArtists.length} total</span></div>
        {sp.artist && <p className={["saved", "suspended", "restored", "merged", "approved", "rejected"].includes(sp.artist) ? "ok" : "err"} role="status">{ARTIST_MSG[sp.artist] ?? ARTIST_MSG.failed}{sp.artist === "merged" && sp.code ? ` Kept ${sp.code}.` : ""}{sp.why ? ` ${sp.why}` : ""}</p>}
        <section className="panel" id="artist-photos" style={{ marginBottom: 12 }} aria-labelledby="aphotos-h">
          <div className="sechead" style={{ margin: 0 }}><h2 id="aphotos-h" style={{ fontSize: 18 }}>Artist photos</h2><span>{photoRows.length} saved · {faceless.length} missing</span></div>
          {sp.aphoto && <p className="ok" role="status">Saved a photo for {sp.aphoto}. Cards without a poster show it now.</p>}
          <p className="fine">A face for workshops with no poster, matched by the artist&apos;s name. One photo per name; uploading again replaces it. Portrait photos work best (cropped to 4:5), under 4 MB.</p>
          {faceless.length > 0 && (
            <p className="fine"><b>Missing on upcoming cards:</b> {faceless.join(", ")}</p>
          )}
          <KeepForm action={saveArtistPhoto} className="row" encType="multipart/form-data">
            <input name="name" aria-label="Artist name" placeholder="Artist name, as on the workshop" list="faceless-names" required style={{ minWidth: 240 }} />
            <datalist id="faceless-names">{faceless.map((n) => <option key={n} value={n} />)}</datalist>
            <input name="photo" type="file" accept="image/*" aria-label="Photo" required />
            <PendingButton className="btn" pendingText="Saving…">Save photo</PendingButton>
          </KeepForm>
          {photoRows.length > 0 && (
            <details style={{ marginTop: 10 }}>
              <summary>All saved photos ({photoRows.length})</summary>
              <ul className="aphotos">
                {photoRows.map((p) => (
                  <li key={p.name_key}>
                    {/* eslint-disable-next-line @next/next/no-img-element -- admin-only thumbnail */}
                    <img src={p.photo_url} alt="" width={80} height={100} loading="lazy" />
                    <span>{p.name}</span>
                    <form action={removeArtistPhoto}><input type="hidden" name="key" value={p.name_key} /><button className="linkbtn" type="submit">Remove</button></form>
                  </li>
                ))}
              </ul>
            </details>
          )}
        </section>
        <section className="panel" id="artist-bios" style={{ marginBottom: 12 }} aria-labelledby="abios-h">
          <div className="sechead" style={{ margin: 0 }}><h2 id="abios-h" style={{ fontSize: 18 }}>Artist bios</h2><span>{bioRows.length} saved</span></div>
          {sp.abio && <p className="ok" role="status">Saved the bio for {sp.abio}. It shows on their artist page.</p>}
          <p className="fine">One or two lines on the artist&apos;s page: their style, crew, best-known choreos. Matched by name, like photos. Saving an empty bio removes it.</p>
          <KeepForm action={saveArtistBio} className="row">
            <input name="name" aria-label="Artist name" placeholder="Artist name, as on the workshop" list="faceless-names" required style={{ minWidth: 220 }} />
            <input name="bio" aria-label="Bio" placeholder="e.g. Bollywood and hip-hop, known for his Jhak Maar Ke choreo" maxLength={280} style={{ flex: 1, minWidth: 260 }} />
            <PendingButton className="btn" pendingText="Saving…">Save bio</PendingButton>
          </KeepForm>
          {bioRows.length > 0 && (
            <details style={{ marginTop: 10 }}>
              <summary>All bios ({bioRows.length})</summary>
              <ul className="fine">{bioRows.map((b) => <li key={b.name_key}><b>{b.name}</b>: {b.bio}</li>)}</ul>
            </details>
          )}
        </section>
        <div className="artistadmin">
          {apps.length > 0 && (
            <section className="panel" style={{ marginBottom: 12 }} aria-labelledby="pending-apps">
              <div className="sechead" style={{ margin: 0 }}><h2 id="pending-apps" style={{ fontSize: 18 }}>Pending applications</h2><span>{apps.length}</span></div>
              {apps.map((a) => (
                <details key={a.id} className="appcard" style={{ borderTop: "1px solid var(--line)", paddingTop: 10, marginTop: 10 }} open={apps.length <= 3}>
                  <summary style={{ cursor: "pointer" }}>
                    <b>{a.name}</b> @{a.instagram}
                    {a.claim && <span className="pill trend">Claims {a.claim.code}</span>}
                    {a.email_matches && <span className="pill live">Email matches</span>}
                    {a.matches.length > 0 && <span className="pill off">{a.matches.length} possible match{a.matches.length > 1 ? "es" : ""}</span>}
                    <span className="sub">Applied {fmtDay(istDay(a.created_at))}</span>
                  </summary>
                  <div className="appcard">
                    <p className="fine">
                      Login: {a.login_email ?? "–"} · Phone: {a.phone}{a.whatsapp ? ` · WhatsApp: ${a.whatsapp}` : ""}
                      {a.showreel_url && <> · <a href={a.showreel_url} target="_blank" rel="noopener noreferrer">Showreel</a></>}
                      {" · "}<a href={`https://www.instagram.com/${a.instagram}/`} target="_blank" rel="noopener noreferrer">Instagram</a>
                    </p>
                    {a.bio && <p className="fine"><b>Bio:</b> {a.bio}</p>}
                    {a.experience && <p className="fine"><b>Experience:</b> {a.experience}</p>}
                    {a.claim && (
                      <p className="fine">Says they&apos;re <b>{a.claim.name}</b> <span className="mono-code" style={{ fontSize: 13 }}>{a.claim.code}</span>{a.claim.instagram ? ` @${a.claim.instagram}` : ""}{a.claim.email ? ` (stored email ${a.claim.email})` : " (no stored email)"}.{a.email_matches ? " Their login email matches." : ""}</p>
                    )}
                    <div className="row">
                      <form action={approveArtist}><input type="hidden" name="app_id" value={a.id} />
                        <PendingButton className="btn" pendingText="Approving…">{a.claim ? `Approve and link ${a.claim.code}` : "Approve"}</PendingButton></form>
                    </div>
                    {a.matches.map((m) => (
                      <form key={m.id} action={approveArtist} className="row">
                        <input type="hidden" name="app_id" value={a.id} /><input type="hidden" name="link_to" value={m.id} />
                        <span>Possible match ({m.why.join(", ")}): <b>{m.name}</b> <span className="mono-code" style={{ fontSize: 13 }}>{m.code}</span>{m.instagram ? ` @${m.instagram}` : ""} <span className={`pill ${ARTIST_STATUS[m.status]?.[1] ?? "off"}`}>{ARTIST_STATUS[m.status]?.[0] ?? m.status}</span></span>
                        {m.status === "listed" && <PendingButton className="btn ghost" pendingText="Linking…">Link to this artist</PendingButton>}
                      </form>
                    ))}
                    <KeepForm action={rejectArtist} className="row">
                      <input type="hidden" name="app_id" value={a.id} />
                      <label className="field" style={{ flex: "1 1 240px" }}>Note to the artist (required to reject)<input name="note" required maxLength={500} placeholder="e.g. We couldn't find your work on Instagram" /></label>
                      <PendingButton className="btn ghost" pendingText="Rejecting…">Reject</PendingButton>
                    </KeepForm>
                  </div>
                </details>
              ))}
            </section>
          )}
          <form method="get" action="/admin" className="row" role="search" style={{ marginBottom: 12 }}>
            <input type="hidden" name="tab" value="artists" />
            <label className="field" style={{ flex: "1 1 220px" }}>Search artists<input id="aq" name="aq" defaultValue={aq} placeholder="Name, @handle or cueD ID" autoCapitalize="none" /></label>
            <label className="field">Status<select id="ast" name="ast" defaultValue={ast}><option value="">All</option><option value="approved">On cueD</option><option value="listed">Listed</option><option value="suspended">Suspended</option></select></label>
            <button className="btn ghost" type="submit">Search</button>
            {(aq || ast) && <Link className="btn ghost" href="/admin#artists">Clear</Link>}
          </form>
          {dupes.length > 0 && (
            <details className="panel" style={{ marginBottom: 12 }}>
              <summary><b>Likely duplicates ({dupes.length})</b> <span className="sub">same name once spaces and dots are ignored</span></summary>
              {dupes.map((g) => g.slice(1).map((d) => (
                <KeepForm key={`${g[0].id}-${d.id}`} action={mergeArtists} className="row" style={{ marginTop: 10 }}>
                  <input type="hidden" name="keep" value={g[0].code} /><input type="hidden" name="drop" value={d.code} />
                  <span>Keep <b>{g[0].name}</b> <span className="mono-code" style={{ fontSize: 13 }}>{g[0].code}</span>{g[0].instagram ? ` @${g[0].instagram}` : ""} ({g[0].workshops} workshops) and merge in <b>{d.name}</b> <span className="mono-code" style={{ fontSize: 13 }}>{d.code}</span>{d.instagram ? ` @${d.instagram}` : ""} ({d.workshops})</span>
                  <label className="row fine"><input type="checkbox" name="confirm" value="yes" required /> Same person</label>
                  <button className="btn ghost" type="submit">Merge</button>
                </KeepForm>
              )))}
            </details>
          )}
          <details className="panel" style={{ marginBottom: 12 }}>
            <summary><b>Merge two artists</b> <span className="sub">by cueD ID</span></summary>
            <KeepForm action={mergeArtists} className="mergeform" style={{ marginTop: 12 }}>
              <label className="field">Keep this cueD ID<input id="merge-keep" name="keep" required minLength={6} maxLength={6} style={{ textTransform: "uppercase" }} /></label>
              <label className="field">Merge in (then delete) this cueD ID<input id="merge-drop" name="drop" required minLength={6} maxLength={6} style={{ textTransform: "uppercase" }} /></label>
              <label className="row fine"><input type="checkbox" name="confirm" value="yes" required /> I&apos;ve checked these are the same person</label>
              <PendingButton pendingText="Merging…">Merge</PendingButton>
            </KeepForm>
            <p className="fine" style={{ marginTop: 8 }}>Workshops, contact details and any login move to the kept record (its own details win where both have one). The other cueD ID is retired. Not possible when both have a login.</p>
          </details>
          <div className="tablewrap" style={{ marginTop: 0 }}>
            <table>
              <thead><tr><th>Artist</th><th>cueD ID</th><th>Instagram</th><th>Status</th><th>Added by</th><th>Workshops</th><th></th></tr></thead>
              <tbody>
                {shownArtists.map((a) => (
                  <tr key={a.id}>
                    <td>{a.photo_url
                      // eslint-disable-next-line @next/next/no-img-element
                      ? <img className="apick-av" src={a.photo_url} alt="" width={32} height={32} loading="lazy" />
                      : <span className="apick-av" style={{ background: gradient(a.name) }} aria-hidden="true">{initials(a.name)}</span>}<b>{a.name}</b>
                      {(a.email || a.phone) && <span className="sub">{[a.phone, a.email].filter(Boolean).join(" · ")}</span>}</td>
                    <td><span className="mono-code" style={{ fontSize: 14 }}>{a.code}</span></td>
                    <td>{a.instagram ? `@${a.instagram}` : "–"}</td>
                    <td><span className={`pill ${ARTIST_STATUS[a.status]?.[1] ?? "off"}`}>{ARTIST_STATUS[a.status]?.[0] ?? a.status}</span></td>
                    <td>{a.created_by_studio ? studioName.get(a.created_by_studio) ?? "–" : "cueD"}</td>
                    <td>{a.workshops}</td>
                    <td>
                      <details>
                        <summary className="btn ghost">Edit</summary>
                        <KeepForm action={saveArtist} className="grid" style={{ marginTop: 10, minWidth: 280 }} errorClassName="err w4">
                          <input type="hidden" name="id" value={a.id} />
                          <label className="field w2">Name<input id={`an-${a.id}`} name="name" required maxLength={80} defaultValue={a.name} /></label>
                          <label className="field w2">Instagram<input id={`ai-${a.id}`} name="instagram" defaultValue={a.instagram ? `@${a.instagram}` : ""} placeholder="@artist" /></label>
                          <label className="field w4">Photo link<input id={`ap-${a.id}`} name="photo_url" type="url" defaultValue={a.photo_url ?? ""} placeholder="https://…" /></label>
                          <label className="field w2">Phone<input id={`aph-${a.id}`} name="phone" type="tel" defaultValue={a.phone ?? ""} /></label>
                          <label className="field w2">WhatsApp<input id={`aw-${a.id}`} name="whatsapp" type="tel" defaultValue={a.whatsapp ?? ""} /></label>
                          <label className="field w4">Email<input id={`ae-${a.id}`} name="email" type="email" defaultValue={a.email ?? ""} /></label>
                          <div className="row w4"><PendingButton>Save artist</PendingButton></div>
                        </KeepForm>
                        <form action={setArtistSuspended} className="row" style={{ marginTop: 8 }}>
                          <input type="hidden" name="id" value={a.id} />
                          <input type="hidden" name="op" value={a.status === "suspended" ? "restore" : "suspend"} />
                          <button className="btn ghost" type="submit">{a.status === "suspended" ? "Unsuspend" : "Suspend"}</button>
                        </form>
                      </details>
                    </td>
                  </tr>
                ))}
                {shownArtists.length === 0 && <tr><td colSpan={7} className="sub">{allArtists.length ? "No artist matches." : "No artists yet. Run migration 0023; artists then appear here as studios add workshops."}</td></tr>}
              </tbody>
            </table>
          </div>
        </div>

        </>)}

        {on("requests") && (<>
        <div className="sechead" style={{ marginTop: 20 }} id="requests"><h2>Workshop requests</h2><span>{requests.length} shown</span></div>
        <form method="get" action="/admin" className="row" style={{ marginBottom: 12 }}>
          <input type="hidden" name="tab" value="requests" />
          <label className="field">Status<select id="rqs" name="rqs" defaultValue={rqs}><option value="">All</option>{Object.entries(STATUS_LABEL).map(([k, [l]]) => <option key={k} value={k}>{l}</option>)}</select></label>
          <label className="field">Studio<select id="rqstudio" name="rqstudio" defaultValue={rqStudio}><option value="">All studios</option>{studioRows.map((st) => <option key={st.id} value={st.id}>{st.name}</option>)}</select></label>
          <button className="btn ghost" type="submit">Filter</button>
        </form>
        <div className="tablewrap" style={{ marginTop: 0 }}>
          <table>
            <thead><tr><th>When</th><th>Artist</th><th>Studio · hall</th><th>Song</th><th>Status</th><th>Sent</th></tr></thead>
            <tbody>
              {requests.map((r) => (
                <tr key={r.id}>
                  <td>{fmtDay(istDay(r.starts_at))}<span className="sub">{r.duration_minutes} min</span></td>
                  <td><b>{r.artist?.name ?? "–"}</b><span className="sub">{r.artist?.code}</span></td>
                  <td>{r.studio?.name ?? "–"}<span className="sub">{r.hall?.name}</span></td>
                  <td>{r.song ?? "–"}{r.suggested_price_inr != null && <span className="sub">₹{r.suggested_price_inr}{r.max_slots ? ` · ${r.max_slots} slots` : ""}</span>}</td>
                  <td><span className={`pill ${STATUS_LABEL[r.status][1]}`}>{STATUS_LABEL[r.status][0]}</span>{r.studio_reply && <span className="sub">{r.studio_reply}</span>}</td>
                  <td>{fmtDay(istDay(r.created_at))}</td>
                </tr>
              ))}
              {requests.length === 0 && <tr><td colSpan={6} className="sub">No requests{rqs || rqStudio ? " match" : " yet"}.</td></tr>}
            </tbody>
          </table>
        </div>

        </>)}

        {on("about") && about && (<>
        <div className="sechead" style={{ marginTop: 20 }}><h2>About page</h2><span><a href="/about" target="_blank" rel="noopener">getcued.in/about</a></span></div>
        {sp.about === "saved" && <p className="ok" role="status">Saved. The About page shows the changes now.</p>}
        {!settingsReady
          ? <p className="fine">Run migrations 0041 and 0042 in Supabase to edit the About page here. Until then it shows the built-in text.</p>
          : <section className="panel"><AboutEditor key={sp.v ?? ""} content={about} /></section>}
        </>)}
        {on("settings") && (<>
        <div className="sechead" style={{ marginTop: 20 }} id="signin"><h2>Sign-in options</h2><span>Google and email codes are always on</span></div>
        {sp.phone === "on" && <p className="ok" role="status">Phone sign-in is on. The login page now shows the Phone tab.</p>}
        {sp.phone === "off" && <p className="ok" role="status">Phone sign-in is off. The login page shows email codes only.</p>}
        {sp.phone === "failed" && <p className="err" role="alert">Couldn&apos;t save that. Try again.</p>}
        {!settingsReady ? <p className="fine">Run migration 0041 in Supabase to get the phone sign-in switch. Until then phone sign-in stays off.</p> : (
          <section className="panel">
            <div className="row" style={{ justifyContent: "space-between", alignItems: "center", gap: 12, flexWrap: "wrap" }}>
              <div>
                <b>Phone (SMS) sign-in</b> <span className={phoneOn ? "pill live" : "pill off"}>{phoneOn ? "On" : "Off"}</span>
                <p className="fine" style={{ margin: "6px 0 0" }}>
                  Dancers and artists get a 6-digit code by text. Turn it on only once an SMS provider (MSG91, Twilio…) is set up in
                  Supabase and the DLT sender ID and template are approved; otherwise sign-in shows &ldquo;Couldn&apos;t send the text&rdquo;.
                  Every text costs money, so keep Supabase&apos;s SMS rate limit low.
                </p>
              </div>
              <form action={togglePhoneSignIn}>
                <input type="hidden" name="on" value={phoneOn ? "0" : "1"} />
                <PendingButton className={phoneOn ? "btn ghost" : "btn"} pendingText="Saving…">{phoneOn ? "Turn phone sign-in off" : "Turn phone sign-in on"}</PendingButton>
              </form>
            </div>
          </section>
        )}

        </>)}

        {on("users") && (<>
        <div className="sechead" style={{ marginTop: 20 }} id="dancers"><h2>User accounts</h2><span>{dancers ? `${dancers.length} newest` : "run migration 0010 to see emails"}</span></div>
        <div className="tablewrap" style={{ marginTop: 0 }}>
          <table>
            <thead><tr><th>Dancer</th><th>Email</th><th>Phone</th><th>Signed in with</th><th>Joined</th></tr></thead>
            <tbody>
              {(dancers ?? []).map((d) => (
                <tr key={d.id}>
                  <td><b>{d.full_name || "–"}</b>{d.signup_source && d.signup_source !== "web" ? <span className="sub">{SRC[d.signup_source]}</span> : null}</td>
                  <td>{d.email ? <a href={`mailto:${d.email}`}>{d.email}</a> : "–"}</td>
                  <td>{d.phone || "–"}</td>
                  <td>{VIA[d.auth_provider ?? ""] ?? d.auth_provider ?? "–"}</td>
                  <td>{d.created_at ? fmtDay(istDay(d.created_at)) : "–"}</td>
                </tr>
              ))}
              {dancers?.length === 0 && <tr><td colSpan={5} className="sub">No dancer accounts yet.</td></tr>}
              {!dancers && <tr><td colSpan={5} className="sub">Run supabase/migrations/0010_profile_email.sql in the Supabase SQL editor to record and show each dancer&apos;s email.</td></tr>}
            </tbody>
          </table>
        </div>

        </>)}

        {on("coupons") && (<>
        <div className="sechead" style={{ marginTop: 20 }} id="coupons"><h2>Coupons</h2></div>
        {sp.coupon && <p className="ok" role="status">{sp.coupon === "added" ? "Code created." : sp.coupon === "paused" ? "Code paused." : "Code is live again."}</p>}
        <div className="tablewrap" style={{ marginTop: 0 }}>
          <table>
            <thead><tr><th>Code</th><th>Studio</th><th>Offer</th><th>Used</th><th>Given</th><th></th></tr></thead>
            <tbody>
              {allCoupons.map((c) => {
                const u = couponUses.get(c.id) ?? { n: 0, inr: 0 };
                const st = couponStatus(c);
                return (
                  <tr key={c.id}>
                    <td><b className="mono-code" style={{ fontSize: 15 }}>{c.code}</b></td>
                    <td>{studioName.get(c.studio_id) ?? "–"}</td>
                    <td>{offerText(c)}</td>
                    <td>{u.n}{c.max_uses ? ` / ${c.max_uses}` : ""}</td>
                    <td>{inr(u.inr)}</td>
                    <td>
                      <form action={adminToggleCoupon} className="row">
                        <span className={st.live ? "pill live" : "pill off"}>{st.label}</span>
                        <input type="hidden" name="id" value={c.id} />
                        <input type="hidden" name="op" value={c.active ? "pause" : "resume"} />
                        <button className="btn ghost" type="submit">{c.active ? "Pause" : "Resume"}</button>
                      </form>
                    </td>
                  </tr>
                );
              })}
              {allCoupons.length === 0 && <tr><td colSpan={6} className="sub">No codes yet. Studios create them on their dashboard.</td></tr>}
            </tbody>
          </table>
        </div>
        <details className="panel" style={{ marginTop: 12 }} >
          <summary><b>+ New code for a studio</b></summary>
          <KeepForm action={adminCreateCoupon} className="coupongrid" style={{ marginTop: 12 }}>
            <label className="field w2">Studio<select id="acp-studio" name="studio_id" required defaultValue=""><option value="" disabled>Pick a studio</option>{studioRows.map((st) => <option key={st.id} value={st.id}>{st.name}</option>)}</select></label>
            <label className="field">Code<input id="acp-code" name="code" required minLength={3} maxLength={20} placeholder="DANCE20" style={{ textTransform: "uppercase" }} /></label>
            <label className="field">Type<select id="acp-kind" name="kind" defaultValue="percent"><option value="percent">% off</option><option value="flat">₹ off</option></select></label>
            <label className="field">How much off<input id="acp-value" name="value" type="number" required min="1" /></label>
            <label className="field">Max discount ₹ (for % off)<input id="acp-cap" name="max_discount_inr" type="number" min="1" /></label>
            <label className="field">Minimum price ₹<input id="acp-min" name="min_order_inr" type="number" min="0" /></label>
            <label className="field">Uses per person<input id="acp-per" name="max_uses_per_email" type="number" min="1" defaultValue={1} /></label>
            <label className="field">Starts<input id="acp-from" name="valid_from" type="date" /></label>
            <label className="field">Ends<input id="acp-until" name="valid_until" type="date" /></label>
            <label className="field">Total uses<input id="acp-uses" name="max_uses" type="number" min="1" /></label>
            <p className="fine w4">Works on all of that studio&apos;s workshops, and the studio funds the discount. Studios can pick specific workshops from their own dashboard.</p>
            <div className="row w4"><button className="btn" type="submit">Create code</button></div>
          </KeepForm>
        </details>

        </>)}

        {on("links") && (<>
        <div className="sechead" style={{ marginTop: 20 }} id="links"><h2>Links</h2><span>What each Instagram link brings in, last 30 days</span></div>
        {!links ? <p className="fine">Run migration 0052 in Supabase to start counting link visits.</p> : (
          <section className="panel">
            <p className="fine" style={{ marginTop: 0 }}>
              Give each post, story or the bio its own link, for example <code>{linkFor("https://www.getcued.in", "riya-reel")}</code> or{" "}
              <code>{linkFor("https://www.getcued.in", "bio")}</code>. A visit is counted once per browser tab; Book taps on that visit count
              towards the same link. Anonymous: no cookies and no personal data. &quot;direct&quot; is everyone who came without a tracked link.
            </p>
            {links.length === 0 ? <p className="fine">No visits from tracked links yet.</p> : (
              <div className="tablewrap" style={{ marginTop: 12 }}><table>
                <thead><tr><th>Source</th><th>Link</th><th>Visits</th><th>Book on studio site</th><th>Booking opened</th><th>Booked on cueD</th></tr></thead>
                <tbody>{links.map((r) => (
                  <tr key={`${r.source}|${r.campaign}`}><td>{r.source}</td><td>{r.campaign ?? "–"}</td><td>{r.visit}</td><td>{r.book_click}</td><td>{r.booking_started}</td><td>{r.booking_done}</td></tr>
                ))}</tbody>
              </table></div>
            )}
          </section>
        )}
        </>)}
        {on("alerts") && (<>
        <div className="sechead" style={{ marginTop: 20 }} id="alerts"><h2>Workshop alerts</h2><span>Daily digest about 8 am, only when something new drops</span></div>
        {sp.digest && <p className="ok" role="status">{digestDone[0] ? `Digest sent: ${digestDone[0]} new workshop${digestDone[0] === 1 ? "" : "s"} to ${digestDone[1] || 0} subscriber${digestDone[1] === 1 ? "" : "s"}.` : "Nothing new since the last digest, so no email went out."}</p>}
        {sp.digest_err && <p className="err" role="alert">Digest didn&apos;t send: {sp.digest_err}</p>}
        {!alerts ? <p className="fine">Run migration 0036 in Supabase to turn on workshop alerts.</p> : (
          <section className="panel">
            <div className="tiles" style={{ marginTop: 0 }}>
              {([[alerts.subscribers, "subscribers"], [alerts.new_this_week, "joined in the last 7 days"], [alerts.unsubscribed, "unsubscribed"]] as [number, string][])
                .map(([v, l]) => <div className="tile" key={l}><b>{v}</b><span>{l}</span></div>)}
            </div>
            <p className="fine" style={{ marginTop: 12 }}>
              Dancers sign up with just an email on the home page and studio pages. Each digest lists the workshops added since the last one
              (imported listings too) and goes out through Resend. Resend&apos;s free plan sends 100 emails a day in total, bookings included, so
              move to its paid plan before the list passes about 80. To pause digests, set ALERTS_DISABLED=true in Vercel.
            </p>
            <div className="row" style={{ marginTop: 12 }}>
              <form action={runAlertDigest}><PendingButton className="btn ghost" pendingText="Sending…">Send today&apos;s digest now</PendingButton></form>
            </div>
            {alerts.digests.length > 0 && (
              <div className="tablewrap" style={{ marginTop: 12 }}>
                <table>
                  <thead><tr><th>Run</th><th>New workshops</th><th>Subscribers</th><th>Sent</th><th>Failed</th><th>Note</th></tr></thead>
                  <tbody>
                    {alerts.digests.map((d) => (
                      <tr key={d.started_at}>
                        <td>{new Date(d.started_at).toLocaleString("en-IN", { timeZone: "Asia/Kolkata", dateStyle: "medium", timeStyle: "short" })}</td>
                        <td>{d.workshops}</td><td>{d.recipients}</td><td>{d.sent}</td><td>{d.failed}</td>
                        <td>{d.error ?? (d.workshops === 0 ? "Nothing new" : d.recipients === 0 ? "No subscribers yet" : "OK")}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>
        )}

        </>)}

        {on("videos") && (() => {
          // Upcoming, visible workshops with no video yet, soonest first.
          const noVideo = all.filter((w) => !w.video_url && w.status === "approved" && w.booking_state !== "over" && w.booking_state !== "removed");
          return (
            <>
              <div className="sechead" style={{ marginTop: 20 }}><h2>Workshops without a video</h2><span>[{noVideo.length}]</span></div>
              <section className="panel">
                <p className="fine" style={{ marginTop: 0 }}>
                  Find the choreo on YouTube by artist and song. Watch a match first (tap its picture), then Use this: it plays on the card
                  right away. Only pick a video of this artist dancing this song; the workshop&apos;s own choreo is often not on YouTube, so
                  leave it empty rather than pick a wrong one. Needs YOUTUBE_API_KEY in Vercel; about 100 searches a day are free.
                </p>
                {noVideo.length === 0 && <p className="fine">Every upcoming workshop has a video.</p>}
                <ul style={{ listStyle: "none", padding: 0, margin: 0, display: "grid", gap: 18 }}>
                  {noVideo.map((w) => (
                    <li key={w.id} style={{ display: "block" }}>
                      <b>{w.song || "Song to be announced"}</b> · {w.choreographer_name}{w.collab_name ? ` × ${w.collab_name}` : ""}
                      <span className="sub"> · {w.studio.name} · {fmtDay(istDay(w.starts_at))}</span>
                      <YouTubeFinder workshopId={w.id} />
                    </li>
                  ))}
                </ul>
              </section>
            </>
          );
        })()}

        {on("imports") && (<>
        <div className="sechead" style={{ marginTop: 20 }} id="imports"><h2>Imported listings</h2><span>Vins Dance Co (6 am) and Dance Inn (6:30 am), daily</span></div>
        {sp.imp && <p className="ok" role="status">Import done: {impDone[0] || 0} added, {impDone[1] || 0} updated, {impDone[2] || 0} hidden.</p>}
        {sp.faces && <p className="ok" role="status">Posters looked at: {facesDone[0] || 0}, faces found on {facesDone[1] || 0}{facesDone[2] ? `; ${facesDone[2]} left for the next run` : ""}.</p>}
        {sp.imp_err && <p className="err" role="alert">Import didn&apos;t run: {sp.imp_err}</p>}
        <section className="panel">
          <p className="fine" style={{ marginTop: 0 }}>
            Workshops at studios that haven&apos;t joined cueD are copied (artist, song, date, time, price, spots and poster) from their own site and
            show &ldquo;Unclaimed&rdquo; with a link to book there. Fix an artist name with Edit; the import keeps your change. To stop
            it for a takedown request, set IMPORTS_DISABLED=true in Vercel and hide the listings below. When the studio joins, untick
            &ldquo;unclaimed&rdquo; for it in Supabase and the import stops. Its imported workshops stay on its page for it to edit.
            Each poster is saved to that studio&apos;s own folder on cueD (after migration 0039), so it stays even if their site
            changes. In Edit, use Replace or &ldquo;Saved posters&rdquo; to swap it; the import never overwrites a poster you changed.
          </p>
          <div className="row">
            <form action={runAllImports}><PendingButton className="btn" pendingText="Importing all studios… (about 45 s)">Run all imports now</PendingButton></form>
            <form action={runVinsImport}><PendingButton className="btn" pendingText="Importing… (about 30 s)">Run Vins import now</PendingButton></form>
            <form action={runDanceInnImport}><PendingButton className="btn" pendingText="Importing… (about 15 s)">Run Dance Inn import now</PendingButton></form>
            <form action={runRtribeImport}><PendingButton className="btn" pendingText="Importing… (a few seconds)">Run Rtribe import now</PendingButton></form>
            <form action={runDnaImport}><PendingButton className="btn" pendingText="Importing… (a few seconds)">Run DNA import now</PendingButton></form>
            <form action={runGoodMoveImport}><PendingButton className="btn" pendingText="Importing… (a few seconds)">Run Good Move import now</PendingButton></form>
            <form action={runManifestImport}><PendingButton className="btn" pendingText="Importing… (a few seconds)">Run Manifest import now</PendingButton></form>
            <form action={runPosterFaces}><PendingButton className="btn ghost" pendingText="Looking for faces… (up to a minute)">Centre posters on faces</PendingButton></form>
          </div>
          {importRuns.length > 0 && (
            <div className="tablewrap" style={{ marginTop: 12 }}>
              <table>
                <thead><tr><th>Run</th><th>Studio</th><th>Result</th><th>Events</th><th>Added</th><th>Updated</th><th>Hidden</th></tr></thead>
                <tbody>
                  {importRuns.map((r) => (
                    <tr key={r.started_at}>
                      <td>{new Date(r.started_at).toLocaleString("en-IN", { timeZone: "Asia/Kolkata", dateStyle: "medium", timeStyle: "short" })}</td>
                      <td>{IMPORT_NAMES[r.source] ?? r.source}</td>
                      <td>{r.ok ? "OK" : r.ok === false ? <span title={r.error ?? ""}>Failed: {r.error}</span> : "Running"}{r.notes?.length ? <span className="sub" title={r.notes.join("\n")}>{r.notes.length} note{r.notes.length === 1 ? "" : "s"}</span> : null}</td>
                      <td>{r.events}</td><td>{r.created}</td><td>{r.updated}</td><td>{r.hidden}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
          {importRuns[0]?.notes?.length ? (
            <details style={{ marginTop: 10 }}>
              <summary className="fine">Notes from the last run, {IMPORT_NAMES[importRuns[0].source] ?? importRuns[0].source} ({importRuns[0].notes.length})</summary>
              <ul className="fine">{importRuns[0].notes.map((n) => <li key={n}>{n}</li>)}</ul>
            </details>
          ) : null}
          {importRuns[0] && importRuns[0].ok === null && <p className="fine">The last run never finished (it ran out of time). Press the button again.</p>}
        </section>

        </>)}

        {on("listings") && (<>
        <div className="sechead" style={{ marginTop: 20 }} id="listings"><h2>All listings</h2><span><Link href="/submit">+ New workshop</Link></span></div>
        {sp.listing === "failed" && <p className="err" role="alert">Couldn&apos;t change that listing. Please try again.</p>}
        {sp.listing === "added" && <p className="ok" role="status">Workshop published. It&apos;s live on the site.</p>}
        {sp.listing === "saved" && <p className="ok" role="status">Workshop updated.</p>}
        <div className="tablewrap">
          <table>
            <thead><tr><th>Date</th><th>Workshop</th><th>Studio</th><th>Filled</th><th>Checked in</th><th>Interested</th><th></th></tr></thead>
            <tbody>
              {all.map((w) => (
                <tr key={w.id}>
                  <td>{fmtDay(istDay(w.starts_at))}</td>
                  <td><span className="swatch" style={{ background: gradient(w.choreographer_name) }} /><b>{w.choreographer_name}</b><span className="sub">{workshopLine(w)}</span></td>
                  <td>{w.studio.name}</td>
                  <td>{w.capacity ? `${w.seats_filled}/${w.capacity}` : "–"}</td>
                  <td>{checkins.get(w.id) ?? 0}</td>
                  <td>♥ {w.interested}</td>
                  <td>
                    <form action={setStatus} className="row">
                      <input type="hidden" name="id" value={w.id} />
                      <StatusPill w={w} />
                      {/* The new status rides in a hidden field: a submit button's own name/value is not sent by this form. */}
                      <input type="hidden" name="status" value={w.status === "approved" ? "rejected" : "approved"} />
                      {w.status === "approved"
                        ? <button className="btn ghost" type="submit">Hide</button>
                        : <button className="btn" type="submit">Show</button>}
                      <Link className="btn ghost" href={`/submit?id=${w.id}`}>Edit</Link>
                    </form>
                  </td>
                </tr>
              ))}
              {all.length === 0 && <tr><td colSpan={7} className="sub">No listings yet.</td></tr>}
            </tbody>
          </table>
        </div>
        </>)}
      </main>
    </>
  );
}
