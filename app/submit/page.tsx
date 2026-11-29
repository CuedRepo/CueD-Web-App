import Link from "next/link";
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { getSupabase, getViewer } from "@/lib/supabase";
import { getStudios } from "@/lib/data";
import { getAdminSupabase } from "@/lib/admin";
import { parseWorkshop } from "@/lib/workshop-input";

export const dynamic = "force-dynamic";
export const metadata = { title: "Workshop · cueD" };

const back = (id: string | null, msg: string) => `/submit?${new URLSearchParams({ ...(id ? { id } : {}), error: msg.slice(0, 120) })}`;

/** Creates a workshop, or saves changes to one (when the form carries an id). */
async function saveWorkshop(formData: FormData) {
  "use server";
  const supabase = await getSupabase();
  const { user, profile } = await getViewer();
  if (!supabase || !user) redirect("/login?next=/submit");
  const isAdmin = profile?.role === "admin";
  const studioId = isAdmin ? String(formData.get("studio_id") ?? "") : profile?.studio_id;
  if (!studioId) redirect("/submit");
  const id = String(formData.get("id") ?? "") || null;
  const parsed = parseWorkshop(Object.fromEntries(formData));
  if ("error" in parsed) redirect(back(id, parsed.error));
  if (Date.parse(parsed.data.starts_at!) < Date.now() - 60_000 && !id) redirect(back(id, "The date and time are in the past."));
  if (parsed.data.capacity != null && (parsed.data.seats_filled ?? 0) > parsed.data.capacity) redirect(back(id, "Filled can't be more than capacity."));
  // Admins write with the service-role client (the admin check is above), as row security could
  // otherwise reject their changes without an error. Studios keep their own row-security rules.
  const db = isAdmin ? (getAdminSupabase() ?? supabase) : supabase;
  if (id) {
    let q = db.from("workshops").update({ ...parsed.data, studio_id: studioId }).eq("id", id);
    if (!isAdmin) q = q.eq("studio_id", studioId);
    const { data, error } = await q.select("id");
    if (error || !data?.length) redirect(back(id, "That didn't save. Check the fields and try again."));
  } else {
    const { error } = await db.from("workshops").insert({ ...parsed.data, studio_id: studioId, status: "approved", submitted_by: user.id });
    if (error) redirect(back(id, "That didn't save. Check the fields and try again."));
  }
  revalidatePath("/");
  redirect(isAdmin ? "/admin#listings" : id ? "/dashboard?edited=1#workshops" : "/dashboard?added=1");
}

type Existing = { id: string; studio_id: string; song: string | null; choreographer_name: string; starts_at: string; duration_minutes: number; price_inr: number | null; capacity: number | null; seats_filled: number; video_url: string | null };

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
      .select("id, studio_id, song, choreographer_name, starts_at, duration_minutes, price_inr, capacity, seats_filled, video_url")
      .eq("id", sp.id).maybeSingle();
    w = data as Existing | null;
    if (w && !isAdmin && w.studio_id !== profile?.studio_id) w = null;
  }
  const when = w ? istParts(w.starts_at) : null;
  const cancel = isAdmin ? "/admin#listings" : "/dashboard";
  return (
    <>
      <section className="stage"><div className="wrap hero small"><h1>{w ? "Edit" : "New"} <span>workshop</span></h1></div></section>
      <main className="wrap">
        {!canSubmit ? (
          <div className="panel narrow"><p>This account isn&apos;t linked to a studio yet. Ask the cueD team to link it.</p></div>
        ) : sp.id && !w ? (
          <div className="panel narrow"><p>That workshop wasn&apos;t found for this account.</p><Link className="btn ghost" href={cancel}>Back</Link></div>
        ) : (
          <form action={saveWorkshop} className="panel grid">
            {sp.error && <p className="err w4" role="alert">{sp.error}</p>}
            {w && <input type="hidden" name="id" value={w.id} />}
            {studios.length > 0 && (
              <label className="field w4">Studio
                <select id="studio_id" name="studio_id" required defaultValue={w?.studio_id}>{studios.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}</select>
              </label>
            )}
            <label className="field w2">Song<input id="song" name="song" required placeholder="Track for the choreo" defaultValue={w?.song ?? ""} /></label>
            <label className="field w2">Artist<input id="choreographer_name" name="choreographer_name" required placeholder="Who's teaching" defaultValue={w?.choreographer_name ?? ""} /></label>
            <label className="field">Date<input id="date" name="date" type="date" required defaultValue={when?.date} /></label>
            <label className="field">Start (IST)<input id="time" name="time" type="time" required defaultValue={when?.time} /></label>
            <label className="field">Minutes<input id="duration_minutes" name="duration_minutes" type="number" min="15" max="600" step="15" defaultValue={w?.duration_minutes ?? 120} /></label>
            <label className="field">Price ₹<input id="price_inr" name="price_inr" type="number" min="0" defaultValue={w?.price_inr ?? ""} /></label>
            <label className="field">Capacity<input id="capacity" name="capacity" type="number" min="1" defaultValue={w?.capacity ?? ""} /></label>
            <label className="field">Filled<input id="seats_filled" name="seats_filled" type="number" min="0" defaultValue={w?.seats_filled ?? 0} /></label>
            <label className="field w4">Instagram reel<input id="video_url" name="video_url" type="url" placeholder="https://www.instagram.com/reel/…" defaultValue={w?.video_url ?? ""} /></label>
            <div className="row w4"><button className="btn" type="submit">{w ? "Save changes" : "Publish"}</button><Link className="btn ghost" href={cancel}>Cancel</Link></div>
          </form>
        )}
      </main>
    </>
  );
}
