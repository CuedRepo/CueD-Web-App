import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { getSupabase, getViewer } from "@/lib/supabase";
import { getAllWorkshopsForAdmin } from "@/lib/data";
import { fmtDay, istDay } from "@/lib/format";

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
    <div style={{ paddingBottom: 60 }}>
      <h1 className="page">All listings</h1>
      <p className="tag">Studios publish their own workshops. Hide any listing that looks wrong; the studio can still see it on their dashboard.</p>
      <div className="tablewrap">
        <table className="dash">
          <thead><tr><th>Date</th><th>Workshop</th><th>Studio</th><th>Spots</th><th>Interested</th><th>Status</th><th></th></tr></thead>
          <tbody>
            {all.map((w) => (
              <tr key={w.id}>
                <td>{fmtDay(istDay(w.starts_at))}</td>
                <td><b>{w.title}</b><br />{w.choreographer_name}{w.song ? ` · ${w.song}` : ""}</td>
                <td>{w.studio.name}</td>
                <td>{w.capacity ? `${w.seats_filled}/${w.capacity}` : "–"}</td>
                <td>{w.interested}</td>
                <td>{w.status === "approved" ? "Live" : w.status === "rejected" ? "Hidden" : "Pending"}</td>
                <td>
                  <form action={setStatus}>
                    <input type="hidden" name="id" value={w.id} />
                    {w.status === "approved"
                      ? <button className="btn ghost" name="status" value="rejected" type="submit">Hide</button>
                      : <button className="btn" name="status" value="approved" type="submit">Make live</button>}
                  </form>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
        {all.length === 0 && <p className="tag" style={{ padding: 12 }}>No listings yet.</p>}
      </div>
    </div>
  );
}
