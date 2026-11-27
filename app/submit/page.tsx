import Link from "next/link";
import { redirect } from "next/navigation";
import { getSupabase, getViewer } from "@/lib/supabase";
import { getStudios } from "@/lib/data";
import { LEVELS } from "@/lib/types";
import { parseWorkshop } from "@/lib/workshop-input";

export const metadata = { title: "New workshop · Dancers WKND" };
const STYLES = ["Hip-hop", "Heels", "Contemporary", "Bollywood", "Commercial", "Popping", "Locking", "Krump", "Dancehall", "Semi-classical"];

async function submitWorkshop(formData: FormData) {
  "use server";
  const supabase = await getSupabase();
  const { user, profile } = await getViewer();
  if (!supabase || !user) redirect("/login?next=/submit");
  const parsed = parseWorkshop(Object.fromEntries(formData));
  if ("error" in parsed) redirect("/submit?error=1");
  const studio_id = profile?.role === "admin" ? String(formData.get("studio_id")) : profile?.studio_id;
  const { error } = await supabase.from("workshops").insert({ ...parsed.data, studio_id, status: "approved", submitted_by: user.id });
  redirect(error ? "/submit?error=1" : "/studio?added=1");
}

export default async function SubmitPage({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const sp = await searchParams;
  const { user, profile } = await getViewer();
  if (!user) redirect("/login?next=/submit");
  const canSubmit = profile?.role === "admin" || (profile?.role === "studio" && profile.studio_id);
  const studios = profile?.role === "admin" ? await getStudios() : [];
  return (
    <>
      <section className="stage"><div className="wrap hero small"><h1>Drop a <span>workshop</span></h1></div></section>
      <main className="wrap">
        {!canSubmit ? (
          <div className="panel narrow"><p>This account isn&apos;t linked to a studio yet. Hit up the Dancers WKND team to link it.</p></div>
        ) : (
          <form action={submitWorkshop} className="panel grid">
            {sp.error && <p className="err w4">That didn&apos;t save. Check the fields and run it back.</p>}
            {studios.length > 0 && (
              <label className="field w4">Studio
                <select id="studio_id" name="studio_id" required>{studios.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}</select>
              </label>
            )}
            <label className="field w2">Artist<input id="choreographer_name" name="choreographer_name" required placeholder="Who's teaching?" /></label>
            <label className="field w2">Song<input id="song" name="song" placeholder="The track for the choreo" /></label>
            <label className="field w2">Title<input id="title" name="title" required placeholder="Heels to a Bollywood remix" /></label>
            <label className="field">Style<input id="style" name="style" required list="styles" placeholder="Heels" /></label>
            <label className="field">Level<select id="level" name="level" defaultValue="Open level">{LEVELS.map((l) => <option key={l}>{l}</option>)}</select></label>
            <label className="field">Date<input id="date" name="date" type="date" required /></label>
            <label className="field">Start (IST)<input id="time" name="time" type="time" required /></label>
            <label className="field">Minutes<input id="duration_minutes" name="duration_minutes" type="number" min="15" step="15" defaultValue="120" /></label>
            <label className="field">Price ₹<input id="price_inr" name="price_inr" type="number" min="0" /></label>
            <label className="field">Capacity<input id="capacity" name="capacity" type="number" min="1" /></label>
            <label className="field">Filled<input id="seats_filled" name="seats_filled" type="number" min="0" defaultValue="0" /></label>
            <label className="field w2">Booking link<input id="registration_url" name="registration_url" type="url" placeholder="https://" /></label>
            <label className="field w4">Instagram reel<input id="video_url" name="video_url" type="url" placeholder="https://www.instagram.com/reel/…" /></label>
            <div className="row w4"><button className="btn" type="submit">Drop it</button><Link className="btn ghost" href="/studio">Nvm</Link></div>
            <datalist id="styles">{STYLES.map((s) => <option key={s} value={s} />)}</datalist>
          </form>
        )}
      </main>
    </>
  );
}
