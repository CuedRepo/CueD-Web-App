import Link from "next/link";
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { getSupabase, getViewer } from "@/lib/supabase";
import { getStudioWorkshops, getStudios } from "@/lib/data";
import { fmtDay, fmtRange, istDay } from "@/lib/format";

export const dynamic = "force-dynamic";
export const metadata = { title: "Studio dashboard · Dancers WKND" };

async function updateSpots(formData: FormData) {
  "use server";
  const supabase = await getSupabase();
  const { profile } = await getViewer();
  if (!supabase || profile?.role !== "studio") redirect("/login?next=/studio");
  const filled = Math.max(0, Number(formData.get("seats_filled")) || 0);
  const capRaw = String(formData.get("capacity") ?? "").trim();
  await supabase
    .from("workshops")
    .update({ seats_filled: filled, capacity: capRaw === "" ? null : Math.max(1, Number(capRaw)) })
    .eq("id", String(formData.get("id")))
    .eq("studio_id", profile.studio_id!);
  revalidatePath("/studio");
  revalidatePath("/");
}

export default async function StudioDashboard() {
  const { user, profile } = await getViewer();
  if (!user) redirect("/login?next=/studio");
  if (profile?.role === "admin") redirect("/admin");
  if (profile?.role !== "studio" || !profile.studio_id) {
    return (
      <div style={{ paddingBottom: 60 }}>
        <h1 className="page">Studio login</h1>
        <p className="tag">You&apos;re signed in, but this account isn&apos;t linked to a studio yet. Ask the Dancers WKND team to link it, then come back here.</p>
      </div>
    );
  }
  const [studio, workshops] = await Promise.all([
    getStudios().then((all) => all.find((s) => s.id === profile.studio_id)),
    getStudioWorkshops(profile.studio_id),
  ]);
  const filled = workshops.reduce((n, w) => n + w.seats_filled, 0);
  const capacity = workshops.reduce((n, w) => n + (w.capacity ?? 0), 0);
  return (
    <div style={{ paddingBottom: 60 }}>
      <h1 className="page">{studio?.name ?? "Your studio"}</h1>
      <p className="tag">Add upcoming workshops and keep the spots-filled count up to date. Dancers see changes within a minute.</p>
      <p style={{ marginTop: 14 }}><Link className="btn" href="/submit">+ Add a workshop</Link></p>
      <div className="tiles">
        {[
          [workshops.filter((w) => w.status === "approved").length, "upcoming workshops"],
          [workshops.reduce((n, w) => n + w.interested, 0), "dancers interested"],
          [filled, "spots filled"],
          [capacity ? `${Math.round((filled / capacity) * 100)}%` : "–", "average fill"],
        ].map(([v, label]) => (
          <div className="tile" key={label}><b>{v}</b><span>{label}</span></div>
        ))}
      </div>
      <div className="tablewrap">
        <table className="dash">
          <thead><tr><th>When</th><th>Workshop</th><th>Interested</th><th>Spots filled / capacity</th><th>Status</th></tr></thead>
          <tbody>
            {workshops.map((w) => (
              <tr key={w.id}>
                <td>{fmtDay(istDay(w.starts_at))}<br /><span className="time">{fmtRange(w.starts_at, w.duration_minutes)}</span></td>
                <td><b>{w.title}</b><br />{w.choreographer_name}{w.song ? ` · ♪ ${w.song}` : ""}</td>
                <td>{w.interested}{w.trending ? " · Trending" : ""}</td>
                <td>
                  <form action={updateSpots} className="seatform">
                    <input type="hidden" name="id" value={w.id} />
                    <input className="field" id={`filled-${w.id}`} name="seats_filled" type="number" min="0" defaultValue={w.seats_filled} aria-label="Spots filled" />
                    /
                    <input className="field" id={`cap-${w.id}`} name="capacity" type="number" min="1" defaultValue={w.capacity ?? ""} aria-label="Capacity" />
                    <button className="btn ghost" type="submit">Save</button>
                  </form>
                </td>
                <td>{w.status === "approved" ? "Live" : w.status === "rejected" ? "Hidden by admin" : "Pending"}</td>
              </tr>
            ))}
          </tbody>
        </table>
        {workshops.length === 0 && <p className="tag" style={{ padding: 12 }}>No workshops yet. Add your first one above.</p>}
      </div>
    </div>
  );
}
