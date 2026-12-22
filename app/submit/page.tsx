import Link from "next/link";
import { redirect } from "next/navigation";
import { after } from "next/server";
import { notifyArtistOfReply, notifyArtistOfWorkshop } from "@/lib/notify";
import { acceptRequest, getStudioRequest } from "@/lib/requests-server";
import { revalidatePath } from "next/cache";
import { getSupabase, getViewer } from "@/lib/supabase";
import { getStudios } from "@/lib/data";
import { getAdminSupabase } from "@/lib/admin";
import { parseWorkshop } from "@/lib/workshop-input";
import { testBookingsAllowed } from "@/lib/bookings";
import { MediaUpload } from "@/components/MediaUpload";
import { KeepForm } from "@/components/KeepForm";
import { PendingButton } from "@/components/PendingButton";
import { VideoField } from "@/components/VideoField";
import { ArtistPicker } from "@/components/ArtistPicker";
import { CollabField } from "@/components/CollabField";
import { artistDisplay, artistJson, getArtist, getArtistByCode, resolveWorkshopArtist } from "@/lib/artists";
import { listHalls } from "@/lib/halls";
import { hallDbError, parseHallId } from "@/lib/hall-input";
import { getSplits, parseSharePercent, saveWorkshopShare } from "@/lib/earnings";
import type { SupabaseClient } from "@supabase/supabase-js";
import { parseTiers, type PriceTier } from "@/lib/price-tiers";
import { PriceTiersField } from "@/components/PriceTiersField";

// The same time limit as /admin, so a slow save (database, artist checks) isn't cut off.
export const maxDuration = 60;
export const dynamic = "force-dynamic";
export const metadata = { title: "Workshop · cueD" };

const back = (id: string | null, msg: string) => `/submit?${new URLSearchParams({ ...(id ? { id } : {}), error: msg.slice(0, 120) })}`;

/** A problem goes back to the form (KeepForm), which shows it without reloading, so nothing typed is lost. */
const failWith = (msg: string) => ({ error: msg });

/** Creates a workshop, or saves changes to one (when the form carries an id). */
async function saveWorkshop(formData: FormData): Promise<{ error: string } | { go: string } | undefined> {
  "use server";
  const supabase = await getSupabase();
  const { user, profile } = await getViewer();
  if (!supabase || !user) redirect("/login?next=/submit");
  const isAdmin = profile?.role === "admin";
  const id = String(formData.get("id") ?? "") || null;
  const studioId = isAdmin ? String(formData.get("studio_id") ?? "") : profile?.studio_id;
  if (!studioId) return failWith("Pick a studio.");
  // Admins write with the service-role client (the admin check is above), as row security could
  // otherwise reject their changes without an error. Studios keep their own row-security rules.
  const db = isAdmin ? (getAdminSupabase() ?? supabase) : supabase;
  // The artist comes from the picker (one shared record per person); the workshop keeps a copy of their name and handle.
  type Current = { choreographer_id: string | null; choreographer_name: string; artist_instagram: string | null };
  let current: Current | null = null;
  if (id) {
    let cq = db.from("workshops").select("choreographer_id, choreographer_name, artist_instagram").eq("id", id);
    if (!isAdmin) cq = cq.eq("studio_id", studioId);
    current = ((await cq.maybeSingle()).data as Current | null) ?? null;
  }
  const form = Object.fromEntries(formData) as Record<string, unknown>;
  const who = await resolveWorkshopArtist({ choreographer_id: form.choreographer_id }, { studioId, current, callerDb: supabase as unknown as SupabaseClient });
  if (!who || "error" in who) return failWith(who?.error ?? "Pick the artist.");
  const parsed = parseWorkshop({ ...form, ...artistDisplay(who.artist) }, false, { studioId, admin: isAdmin });
  // The hall select only shows when the studio has halls; leaving it out keeps the workshop's hall as it is.
  const hallId = formData.has("hall_id") ? parseHallId(formData.get("hall_id")) : undefined;
  if (hallId === false) return failWith("Pick one of your halls, or no specific hall.");
  const hall = hallId === undefined ? {} : { hall_id: hallId };
  // Accepting an artist's request (Requests → Accept): it must be this studio's and still waiting.
  const requestId = !id && !isAdmin ? String(formData.get("request_id") ?? "") || null : null;
  if (requestId) {
    const req = await getStudioRequest(supabase as unknown as SupabaseClient, studioId, requestId);
    if (!req || req.status !== "pending") return failWith("That request isn't waiting for an answer any more. Save it as a normal workshop, or go back to Requests.");
  }
  // The collab artist (a second choreographer, migration 0040), only when the form had the field: empty clears it.
  let collab: { collab_choreographer_id: string | null; collab_name: string | null; collab_instagram: string | null } | Record<string, never> = {};
  if (formData.has("collab_choreographer_id")) {
    const cid = String(formData.get("collab_choreographer_id") ?? "").trim();
    if (!cid) collab = { collab_choreographer_id: null, collab_name: null, collab_instagram: null };
    else {
      if (cid === who.artist.id) return failWith("The collab artist is the same as the main artist. Pick someone else, or remove the collab.");
      const c = await getArtist(cid, supabase as unknown as SupabaseClient);
      if (!c) return failWith("That collab artist isn't on cueD. Pick them again.");
      if (c.status === "suspended") {
        const was = id ? (await db.from("workshops").select("collab_choreographer_id").eq("id", id).maybeSingle()).data?.collab_choreographer_id : null;
        if (was !== c.id) return failWith("That collab artist isn't available on cueD right now. Pick someone else.");
      }
      collab = { collab_choreographer_id: c.id, collab_name: c.name, collab_instagram: c.instagram };
    }
  }
  // A different artist on an existing workshop gets their own "you're on cueD" email.
  const artistChanged = !!id && current?.choreographer_id !== who.artist.id;
  if ("error" in parsed) return failWith(parsed.error);
  if (Date.parse(parsed.data.starts_at!) < Date.now() - 60_000 && !id) return failWith("The date and time are in the past.");
  if (parsed.data.capacity != null && (parsed.data.seats_filled ?? 0) > parsed.data.capacity) return failWith("Filled can't be more than capacity.");
  // Empty means "use the studio's default split".
  const share = parseSharePercent(formData.get("artist_share_percent"));
  if (share === false) return failWith("Artist share must be a whole number from 0 to 100.");
  let savedId = id;
  if (id) {
    let q = db.from("workshops").update({ ...parsed.data, ...hall, ...collab, choreographer_id: who.artist.id, studio_id: studioId, ...(artistChanged ? { artist_notified_at: null } : {}) }).eq("id", id);
    if (!isAdmin) q = q.eq("studio_id", studioId);
    const { data, error } = await q.select("id");
    if (error || !data?.length) return failWith(error?.message.includes("workshop_hall") ? hallDbError(error.message).message : error?.message.includes("price_tiers") ? "Early bird prices aren't switched on yet. Clear those rows and save, or ask the cueD team." : "That didn't save. Check the fields and try again.");
  } else {
    const { data, error } = await db.from("workshops").insert({ ...parsed.data, ...hall, ...collab, choreographer_id: who.artist.id, studio_id: studioId, status: "approved", submitted_by: user.id,
      // From a request the artist gets the "accepted" email instead of the "you're listed" one.
      ...(requestId ? { artist_notified_at: new Date().toISOString() } : {}) }).select("id").single();
    if (error || !data) return failWith(error?.message.includes("workshop_hall") ? hallDbError(error.message).message : error?.message.includes("price_tiers") ? "Early bird prices aren't switched on yet. Clear those rows and save, or ask the cueD team." : "That didn't save. Check the fields and try again.");
    savedId = data.id as string;
  }
  const splitErr = await saveWorkshopShare(db as unknown as SupabaseClient, studioId, savedId!, share);
  // Clearing a split before migration 0020 is a no-op, not an error.
  // The workshop exists now, so reopen it for editing (saving again must not create a second one).
  if (splitErr && share != null) redirect(back(savedId, `The workshop is saved, but its split isn't: ${splitErr}`));
  // Email the artist once (never holds up the save; skipped quietly without an email or Resend).
  if (requestId) {
    const acc = await acceptRequest(supabase as unknown as SupabaseClient, requestId, savedId!);
    revalidatePath("/dashboard", "layout");
    if ("error" in acc) redirect(`/dashboard/workshops?added=1&request_err=${encodeURIComponent(acc.error)}`);
    after(() => notifyArtistOfReply(requestId));
    revalidatePath("/");
    redirect("/dashboard/requests?accepted=1");
  }
  if (!id || artistChanged) after(() => notifyArtistOfWorkshop(savedId!));
  revalidatePath("/");
  // Saved: the form opens the list itself (KeepForm "go"), so a slow list page can't make the save look failed.
  return { go: isAdmin ? `/admin?tab=listings&listing=${id ? "saved" : "added"}` : id ? "/dashboard/workshops?edited=1" : "/dashboard/workshops?added=1" };
}

type Existing = { price_tiers?: PriceTier[] | null; id: string; studio_id: string; hall_id?: string | null; song: string | null; choreographer_id: string | null; choreographer_name: string; artist_instagram: string | null; starts_at: string; duration_minutes: number; price_inr: number | null; capacity: number | null; seats_filled: number; poster_url: string | null; video_url: string | null };

/** Date and time in Bengaluru for the form's date/time inputs. */
function istParts(iso: string) {
  const d = new Date(Date.parse(iso) + 330 * 60_000).toISOString();
  return { date: d.slice(0, 10), time: d.slice(11, 16) };
}

export default async function SubmitPage({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const sp = await searchParams;
  const { user, profile } = await getViewer();
  if (!user) redirect(`/login?next=${encodeURIComponent(sp.id ? `/submit?id=${sp.id}` : "/submit")}`);
  const isAdmin = profile?.role === "admin";
  const canSubmit = isAdmin || (profile?.role === "studio" && profile.studio_id);
  const studios = isAdmin ? await getStudios() : [];
  let w: Existing | null = null;
  if (canSubmit && sp.id) {
    const supabase = (await getSupabase())!;
    const { data } = await supabase.from("workshops")
      .select("id, studio_id, hall_id, song, choreographer_id, choreographer_name, artist_instagram, starts_at, duration_minutes, price_inr, capacity, seats_filled, poster_url, video_url")
      .eq("id", sp.id).maybeSingle();
    w = data as Existing | null;
    // Price tiers on their own (migration 0044): before it runs the read fails and the form shows no tiers.
    if (w) w.price_tiers = parseTiers(((await supabase.from("workshops").select("price_tiers").eq("id", w.id).maybeSingle()).data as { price_tiers?: unknown } | null)?.price_tiers);
    if (w && !isAdmin && w.studio_id !== profile?.studio_id) w = null;
  }
  // Accepting an artist's request: the form starts filled in from it (studio logins, new workshops only).
  const reqId = !w && !isAdmin && profile?.studio_id ? sp.request : undefined;
  const req = reqId ? await getStudioRequest((await getSupabase()) as unknown as SupabaseClient, profile!.studio_id!, reqId) : null;
  const fromReq = req?.status === "pending" ? req : null;
  const when = w ? istParts(w.starts_at) : fromReq ? istParts(fromReq.starts_at) : null;
  // The artist/studio split: this workshop's own, if it has one, else the studio default (private to the studio).
  const splitStudio = w?.studio_id ?? (isAdmin ? null : profile?.studio_id ?? null);
  const splits = canSubmit && splitStudio ? await getSplits((isAdmin ? getAdminSupabase() ?? (await getSupabase())! : (await getSupabase())!) as unknown as SupabaseClient, splitStudio) : null;
  const ownShare = w && splits ? splits.overrides.get(w.id) ?? null : null;
  const defaultShare = splits?.defaultShare ?? 70;
  const cancel = isAdmin ? "/admin?tab=listings" : "/dashboard/workshops";
  const v = (stored: string | number | null | undefined) => (stored == null ? "" : String(stored));
  // The picked artist. Older workshops not linked yet start with
  // their artist's name in the search box.
  // "Create a workshop with them" (Artists tab): /submit?artist={cueD ID} starts with that artist picked.
  const fromCode = !w && !fromReq && sp.artist ? await getArtistByCode(sp.artist, (await getSupabase()) as unknown as SupabaseClient) : null;
  const pickedId = v(w?.choreographer_id ?? fromReq?.choreographer_id ?? fromCode?.id);
  const picked = canSubmit && pickedId ? await getArtist(pickedId, (await getSupabase()) as unknown as SupabaseClient) : null;
  // The collab artist (migration 0040). The field only shows once the columns exist, so saving never fails before it.
  let collabReady = false;
  let collabId: string | null = null;
  if (canSubmit) {
    const q = await (await getSupabase())!.from("workshops").select("collab_choreographer_id")
      .eq("id", w?.id ?? "00000000-0000-0000-0000-000000000000").maybeSingle();
    collabReady = !q.error;
    collabId = ((q.data as { collab_choreographer_id?: string | null } | null)?.collab_choreographer_id) ?? null;
  }
  const collabArtist = collabId ? await getArtist(collabId, (await getSupabase()) as unknown as SupabaseClient) : null;
  // Halls of the workshop's studio (active ones, plus the workshop's own hall if it was since hidden). The admin only
  // gets the list when editing, as a new workshop's studio isn't picked yet. One hall: preselected on a new workshop.
  const hallStudio = w?.studio_id ?? (isAdmin ? null : profile?.studio_id ?? null);
  const halls = canSubmit && hallStudio
    ? ((await listHalls((isAdmin ? getAdminSupabase() : null) ?? ((await getSupabase()) as unknown as SupabaseClient), hallStudio)) ?? []).filter((h) => h.active || h.id === w?.hall_id)
    : [];
  const hallDefault = v(w ? w.hall_id : fromReq ? fromReq.hall_id : halls.length === 1 ? halls[0].id : "");
  const requestField = v(fromReq?.id);
  // A studio without payouts can publish paid workshops. With test bookings on (ALLOW_TEST_BOOKINGS), dancers book
  // without paying online and the studio collects at the door; otherwise dancers see "Opens soon".
  let paymentsOn = true;
  if (!isAdmin && canSubmit) {
    const { data } = await (await getSupabase())!.rpc("my_studio_private").maybeSingle();
    paymentsOn = Boolean((data as { payout_account_id?: string | null } | null)?.payout_account_id);
  }
  return (
    <>
      <section className="stage"><div className="wrap hero small"><h1>{w ? "Edit" : "New"} <span>workshop</span></h1></div></section>
      <main className="wrap">
        {!canSubmit ? (
          <div className="panel narrow"><p>Only studios publish workshops. This account isn&apos;t a studio login: studios sign in with their studio name under Sign in → Studio.</p><Link className="btn ghost" href="/">Browse workshops</Link></div>
        ) : sp.id && !w ? (
          <div className="panel narrow"><p>That workshop wasn&apos;t found for this account.</p><Link className="btn ghost" href={cancel}>Back</Link></div>
        ) : (
          <KeepForm action={saveWorkshop} className="panel grid" errorClassName="err w4">
            {sp.error && <p className="err w4" role="alert">{sp.error}</p>}
            {w && <input type="hidden" name="id" value={w.id} />}
            {requestField && <input type="hidden" name="request_id" value={requestField} />}
            {fromReq && <p className="ok w4" role="status">Accepting {fromReq.artist?.name ?? "the artist"}&apos;s request. Check the details and publish: the request is accepted when you save.</p>}
            {reqId && !fromReq && <p className="err w4" role="alert">That request isn&apos;t waiting for an answer any more.</p>}
            {studios.length > 0 && (
              <label className="field w4">Studio
                <select id="studio_id" name="studio_id" required defaultValue={v(w?.studio_id)}><option value="" disabled>Pick a studio</option>{studios.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}</select>
              </label>
            )}
            <div className="w4"><ArtistPicker name="choreographer_id" initial={picked ? artistJson(picked) : null}
              initialQuery={w && !w.choreographer_id ? w.choreographer_name : undefined} studioField={isAdmin ? "studio_id" : undefined} /></div>
            {collabReady && <div className="w4"><CollabField initial={collabArtist ? artistJson(collabArtist) : null} studioField={isAdmin ? "studio_id" : undefined} /></div>}
            <label className="field w4">Song<input id="song" name="song" required placeholder="Track for the choreo" defaultValue={v(w?.song ?? fromReq?.song)} /></label>
            {halls.length > 0 && (
              <label className="field w4">Hall
                <select id="hall_id" name="hall_id" defaultValue={hallDefault}>
                  <option value="">No specific hall</option>
                  {halls.map((h) => <option key={h.id} value={h.id}>{h.name}{h.capacity_people ? ` (${h.capacity_people} people)` : ""}</option>)}
                </select>
              </label>
            )}
            <label className="field">Date<input id="date" name="date" type="date" required defaultValue={v(when?.date)} /></label>
            <label className="field">Start (IST)<input id="time" name="time" type="time" required defaultValue={v(when?.time)} /></label>
            <label className="field">Minutes<input id="duration_minutes" name="duration_minutes" type="number" min="15" max="600" step="15" defaultValue={v(w?.duration_minutes ?? fromReq?.duration_minutes ?? 120)} /></label>
            <label className="field">Price ₹<input id="price_inr" name="price_inr" type="number" min="0" defaultValue={v(w?.price_inr ?? fromReq?.suggested_price_inr)} /></label>
            <label className="field">Capacity<input id="capacity" name="capacity" type="number" min="1" defaultValue={v(w?.capacity ?? fromReq?.max_slots)} /></label>
            <label className="field">Filled<input id="seats_filled" name="seats_filled" type="number" min="0" defaultValue={v(w?.seats_filled ?? 0)} /></label>
            <PriceTiersField tiers={w?.price_tiers ?? null} />
            {!paymentsOn && (testBookingsAllowed
              ? <p className="fine w4">Dancers can book now. Online payment isn&apos;t on yet, so collect payment at the studio.</p>
              : <p className="fine w4">Online payments aren&apos;t set up for your studio yet, so a paid workshop shows &ldquo;Opens soon&rdquo; and can&apos;t be booked (dancers can tap ♥). Free workshops (price 0) can be booked now. Ask the cueD team to switch on payments.</p>)}
            <label className="field">Artist share %<input id="artist_share_percent" name="artist_share_percent" type="number" min="0" max="100" step="1" inputMode="numeric" placeholder={`${defaultShare} (default)`} defaultValue={v(ownShare)} /></label>
            <p className="fine w2 splitnote">Artist&apos;s share of this workshop&apos;s takings; your studio keeps the rest. Leave empty to use your default ({defaultShare}% artist / {100 - defaultShare}% studio). Only you see this.</p>
            <div className="w4"><MediaUpload kind="poster" name="poster_url" label="Poster" defaultUrl={v(w?.poster_url)} studioField={isAdmin ? "studio_id" : undefined}
              hint="Optional. No poster? We'll make one from the artist and song." /></div>
            <div className="w4"><VideoField defaultUrl={v(w?.video_url) || null} studioField={isAdmin ? "studio_id" : undefined} /></div>
            <div className="row w4"><PendingButton>{w ? "Save changes" : "Publish"}</PendingButton><Link className="btn ghost" href={cancel}>Cancel</Link></div>
          </KeepForm>
        )}
      </main>
    </>
  );
}
