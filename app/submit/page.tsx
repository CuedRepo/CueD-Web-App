import Link from "next/link";
import { redirect } from "next/navigation";
import { getSupabase, getViewer } from "@/lib/supabase";
import { getStudios } from "@/lib/data";
import { LEVELS } from "@/lib/types";

export const metadata = { title: "Add a workshop · Dancers WKND" };

async function submitWorkshop(formData: FormData) {
  "use server";
  const supabase = await getSupabase();
  const { user, profile } = await getViewer();
  if (!supabase || !user) redirect("/login?next=/submit");
  const s = (k: string) => String(formData.get(k) ?? "").trim();
  const studio_id = profile?.role === "admin" ? s("studio_id") : profile?.studio_id;
  const date = s("date"), time = s("time");
  const reg = s("registration_url");
  const { error } = await supabase.from("workshops").insert({
    title: s("title"),
    studio_id,
    choreographer_name: s("choreographer_name"),
    style: s("style"),
    level: s("level") || "Open level",
    starts_at: new Date(`${date}T${time}:00+05:30`).toISOString(),
    duration_minutes: Number(s("duration_minutes")) || 120,
    price_inr: s("price_inr") === "" ? null : Number(s("price_inr")),
    registration_url: /^https?:\/\//.test(reg) ? reg : null,
    source_url: s("source_url") || null,
    song: s("song") || null,
    video_url: s("video_url") || null,
    capacity: s("capacity") === "" ? null : Math.max(1, Number(s("capacity"))),
    seats_filled: Math.max(0, Number(s("seats_filled")) || 0),
    status: "approved",
    submitted_by: user.id,
  });
  redirect(error ? "/submit?error=1" : "/studio?added=1");
}

export default async function SubmitPage({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const sp = await searchParams;
  const { user, profile } = await getViewer();

  if (!user) {
    return (
      <div style={{ paddingBottom: 60 }}>
        <h1 className="page">Add a workshop</h1>
        <p className="tag">Studios sign in here to add their upcoming workshops.</p>
        <p style={{ marginTop: 16 }}><Link className="btn" href="/login?next=/studio">Studio sign in</Link></p>
      </div>
    );
  }

  const canSubmit = profile?.role === "admin" || (profile?.role === "studio" && profile.studio_id);
  if (!canSubmit) {
    return (
      <div style={{ paddingBottom: 60 }}>
        <h1 className="page">Add a workshop</h1>
        <p className="tag">Your account isn&apos;t linked to a studio yet. Ask the Dancers WKND team to link it, then come back here.</p>
      </div>
    );
  }

  const studios = profile?.role === "admin" ? await getStudios() : [];
  return (
    <div style={{ paddingBottom: 60 }}>
      <h1 className="page">Add a workshop</h1>
      <p className="tag">Your workshop goes live as soon as you save it. You can update spots filled later from your dashboard.</p>
      {sp.error && <p className="err">That didn&apos;t save. Check the fields and try again.</p>}
      <form action={submitWorkshop} className="stack" style={{ marginTop: 16 }}>
        <label className="full">Workshop title<input className="field" id="title" name="title" required placeholder="Heels choreography to a Bollywood remix" /></label>
        {studios.length > 0 && (
          <label className="full">Studio
            <select id="studio_id" name="studio_id" required>{studios.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}</select>
          </label>
        )}
        <label>Artist / choreographer<input className="field" id="choreographer_name" name="choreographer_name" required /></label>
        <label>Song<input className="field" id="song" name="song" placeholder="Song the choreography is set to" /></label>
        <label>Style<input className="field" id="style" name="style" required placeholder="Hip-hop, Heels, Contemporary…" /></label>
        <label>Date<input className="field" id="date" name="date" type="date" required /></label>
        <label>Start time (IST)<input className="field" id="time" name="time" type="time" required /></label>
        <label>Duration (minutes)<input className="field" id="duration_minutes" name="duration_minutes" type="number" min="15" step="15" defaultValue="120" /></label>
        <label>Level
          <select id="level" name="level" defaultValue="Open level">{LEVELS.map((l) => <option key={l}>{l}</option>)}</select>
        </label>
        <label>Price (₹)<input className="field" id="price_inr" name="price_inr" type="number" min="0" /></label>
        <label>Registration link<input className="field" id="registration_url" name="registration_url" type="url" placeholder="https://" /></label>
        <label>Capacity<input className="field" id="capacity" name="capacity" type="number" min="1" /></label>
        <label>Spots already filled<input className="field" id="seats_filled" name="seats_filled" type="number" min="0" defaultValue="0" /></label>
        <label className="full">Artist&apos;s choreography video (Instagram post or reel link)<input className="field" id="video_url" name="video_url" type="url" placeholder="https://www.instagram.com/reel/…" /></label>
        <label className="full">Announcement post (optional)<input className="field" id="source_url" name="source_url" type="url" placeholder="Instagram post link" /></label>
        <div className="full"><button className="btn" type="submit">Publish workshop</button></div>
      </form>
    </div>
  );
}
