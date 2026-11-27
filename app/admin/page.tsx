import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { getSupabase, getViewer } from "@/lib/supabase";
import { getAllWorkshopsForAdmin } from "@/lib/data";
import { fmtDay, istDay } from "@/lib/format";
import { gradient } from "@/lib/styles";

export const dynamic = "force-dynamic";
export const metadata = { title: "Admin · Dancers WKND" };

async function setStatus(formData: FormData) {
  "use server";
  const { profile } = await getViewer();
  const supabase = await getSupabase();
  if (!supabase || profile?.role !== "admin") redirect("/");
  const status = formData.get("status") === "approved" ? "approved" : "rejected";
  await supabase.from("workshops").update({ status }).eq("id", String(formData.get("id")));
  revalidatePath("/admin");
  revalidatePath("/");
}

export default async function AdminPage() {
  const { profile } = await getViewer();
  if (profile?.role !== "admin") redirect("/login?next=/admin");
  const all = await getAllWorkshopsForAdmin();
  return (
    <>
      <section className="stage"><div className="wrap hero small"><h1>All <span>listings</span></h1></div></section>
      <main className="wrap">
        <div className="tablewrap">
          <table>
            <thead><tr><th>Date</th><th>Workshop</th><th>Studio</th><th>Filled</th><th>Interested</th><th></th></tr></thead>
            <tbody>
              {all.map((w) => (
                <tr key={w.id}>
                  <td>{fmtDay(istDay(w.starts_at))}</td>
                  <td><span className="swatch" style={{ background: gradient(w.style) }} /><b>{w.choreographer_name}</b><span className="sub">{w.title}{w.song ? ` · ♪ ${w.song}` : ""}</span></td>
                  <td>{w.studio.name}</td>
                  <td>{w.capacity ? `${w.seats_filled}/${w.capacity}` : "–"}</td>
                  <td>♥ {w.interested}</td>
                  <td>
                    <form action={setStatus} className="row">
                      <input type="hidden" name="id" value={w.id} />
                      {w.status === "approved" ? <span className="pill live">Live</span> : <span className="pill off">Hidden</span>}
                      {w.status === "approved"
                        ? <button className="btn ghost" name="status" value="rejected" type="submit">Hide</button>
                        : <button className="btn" name="status" value="approved" type="submit">Show</button>}
                    </form>
                  </td>
                </tr>
              ))}
              {all.length === 0 && <tr><td colSpan={6} className="sub">No listings yet.</td></tr>}
            </tbody>
          </table>
        </div>
      </main>
    </>
  );
}
