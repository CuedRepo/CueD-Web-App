import Link from "next/link";
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { getSupabase, getViewer } from "@/lib/supabase";
import { getStudioWorkshops, getStudios } from "@/lib/data";
import { fmtDay, fmtRange, istDay } from "@/lib/format";
import { gradient, initials } from "@/lib/styles";

export const dynamic = "force-dynamic";
export const metadata = { title: "Studio dashboard · Dancers WKND" };

async function updateSpots(formData: FormData) {
  "use server";
  const supabase = await getSupabase();
  const { profile } = await getViewer();
  if (!supabase || profile?.role !== "studio" || !profile.studio_id) redirect("/login?next=/studio");
  const filled = Math.max(0, Number(formData.get("seats_filled")) || 0);
  const capRaw = String(formData.get("capacity") ?? "").trim();
  await supabase
    .from("workshops")
    .update({ seats_filled: filled, capacity: capRaw === "" ? null : Math.max(1, Number(capRaw)) })
    .eq("id", String(formData.get("id")))
    .eq("studio_id", profile.studio_id);
  revalidatePath("/studio");
  revalidatePath("/");
}

export default async function StudioDashboard({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const sp = await searchParams;
  const { user, profile } = await getViewer();
  if (!user) redirect("/login?next=/studio");
  if (profile?.role === "admin") redirect("/admin");
  if (profile?.role !== "studio" || !profile.studio_id) {
    return (
      <>
        <section className="stage"><div className="wrap hero small"><h1>For <span>studios</span></h1></div></section>
        <main className="wrap"><div className="panel narrow"><p>This account isn&apos;t linked to a studio yet. Ask the Dancers WKND team to link it.</p></div></main>
      </>
    );
  }
  const [studio, workshops] = await Promise.all([
    getStudios().then((all) => all.find((s) => s.id === profile.studio_id)),
    getStudioWorkshops(profile.studio_id),
  ]);
  const name = studio?.name ?? "Your studio";
  const live = workshops.filter((w) => w.status === "approved");
  const filled = live.reduce((n, w) => n + w.seats_filled, 0);
  const capacity = live.reduce((n, w) => n + (w.capacity ?? 0), 0);
  const tiles: [string | number, string][] = [
    [live.length, "upcoming"],
    [live.reduce((n, w) => n + w.interested, 0), "interested"],
    [filled, "spots filled"],
    [capacity ? `${Math.round((filled / capacity) * 100)}%` : "–", "avg fill"],
  ];
  return (
    <>
      <section className="stage"><div className="wrap hero small"><h1>For <span>studios</span></h1></div></section>
      <main className="wrap">
        <div className="dashhead">
          <h1><span className="mono" style={{ background: gradient(name) }}>{initials(name)}</span>{name}</h1>
          <Link className="btn" href="/submit">+ New workshop</Link>
        </div>
        <div className="tiles">{tiles.map(([v, l]) => <div className="tile" key={l}><b>{v}</b><span>{l}</span></div>)}</div>
        {sp.added && <p className="ok">Published · it&apos;s live on Workshops</p>}
        <div className="tablewrap">
          <table>
            <thead><tr><th>When</th><th>Workshop</th><th>Interested</th><th>Filled / capacity</th><th></th></tr></thead>
            <tbody>
              {workshops.map((w) => (
                <tr key={w.id}>
                  <td>{fmtDay(istDay(w.starts_at))}<span className="sub">{fmtRange(w.starts_at, w.duration_minutes)}</span></td>
                  <td><span className="swatch" style={{ background: gradient(w.style) }} /><b>{w.choreographer_name}</b><span className="sub">{w.title}{w.song ? ` · ♪ ${w.song}` : ""}</span></td>
                  <td>♥ {w.interested} {w.trending && <span className="pill trend">Trending</span>}</td>
                  <td>
                    <form action={updateSpots} className="seat">
                      <input type="hidden" name="id" value={w.id} />
                      <input id={`filled-${w.id}`} name="seats_filled" type="number" min="0" defaultValue={w.seats_filled} aria-label="Spots filled" />/
                      <input id={`cap-${w.id}`} name="capacity" type="number" min="1" defaultValue={w.capacity ?? ""} aria-label="Capacity" />
                      <button type="submit">Save</button>
                    </form>
                  </td>
                  <td>{w.status === "approved" ? <span className="pill live">Live</span> : <span className="pill off">Hidden</span>}</td>
                </tr>
              ))}
              {workshops.length === 0 && <tr><td colSpan={5} className="sub">No workshops yet.</td></tr>}
            </tbody>
          </table>
        </div>
      </main>
    </>
  );
}
