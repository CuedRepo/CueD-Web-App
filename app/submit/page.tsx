import Link from "next/link";
import { redirect } from "next/navigation";
import { getSupabase, getViewer } from "@/lib/supabase";
import { getStudios } from "@/lib/data";
import { LEVELS } from "@/lib/types";

export const metadata = { title: "New workshop · Dancers WKND" };
const STYLES = ["Hip-hop", "Heels", "Contemporary", "Bollywood", "Commercial", "Popping", "Locking", "Krump", "Dancehall", "Semi-classical"];

async function submitWorkshop(formData: FormData) {
  "use server";
  const supabase = await getSupabase();
  const { user, profile } = await getViewer();
  if (!supabase || !user) redirect("/login?next=/submit");
  const s = (k: string) => String(formData.get(k) ?? "").trim();
  const url = (k: string) => (/^https?:\/\//.test(s(k)) ? s(k) : null);
  const studio_id = profile?.role === "admin" ? s("studio_id") : profile?.studio_id;
  const { error } = await supabase.from("workshops").insert({
    title: s("title"),
    studio_id,
    choreographer_name: s("choreographer_name"),
    song: s("song") || null,
    style: s("style"),
    level: s("level") || "Open level",
    starts_at: new Date(`${s("date")}T${s("time")}:00+05:30`).toISOString(),
    duration_minutes: Number(s("duration_minutes")) || 120,
    price_inr: s("price_inr") === "" ? null : Number(s("price_inr")),
    capacity: s("capacity") === "" ? null : Math.max(1, Number(s("capacity"))),
    seats_filled: Math.max(0, Number(s("seats_filled")) || 0),
    registration_url: url("registration_url"),
    video_url: url("video_url"),
    status: "approved",
    submitted_by: user.id,
  });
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
      <section className="stage"><div className="wrap hero small"><h1>New <span>workshop</span></h1></div></section>
      <main className="wrap">
        {!canSubmit ? (
          <div className="panel narrow"><p>This account isn&apos;t linked to a studio yet. Ask the Dancers WKND team to link it.</p></div>
        ) : (
          <form action={submitWorkshop} className="panel grid">
            {sp.error && <p className="err w4">That didn&apos;t save. Check the fields and try again.</p>}
            {studios.length > 0 && (
              <label className="field w4">Studio
                <select id="studio_id" name="studio_id" required>{studios.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}</select>
              </label>
            )}
            <label className="field w2">Artist<input id="choreographer_name" name="choreographer_name" required placeholder="Who's teaching" /></label>
            <label className="field w2">Song<input id="song" name="song" placeholder="Track for the choreo" /></label>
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
            <div className="row w4"><button className="btn" type="submit">Publish</button><Link className="btn ghost" href="/studio">Cancel</Link></div>
            <datalist id="styles">{STYLES.map((s) => <option key={s} value={s} />)}</datalist>
          </form>
        )}
      </main>
    </>
  );
}
