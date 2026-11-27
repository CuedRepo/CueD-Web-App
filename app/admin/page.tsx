import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { getSupabase, getViewer } from "@/lib/supabase";
import { getPendingWorkshops } from "@/lib/data";
import { WorkshopCard } from "@/components/WorkshopCard";

export const dynamic = "force-dynamic";
export const metadata = { title: "Review queue · Dancers WKND" };

async function review(formData: FormData) {
  "use server";
  const { profile } = await getViewer();
  const supabase = await getSupabase();
  if (!supabase || profile?.role !== "admin") redirect("/");
  const status = formData.get("decision") === "approve" ? "approved" : "rejected";
  await supabase.from("workshops").update({ status }).eq("id", String(formData.get("id")));
  revalidatePath("/admin");
  revalidatePath("/");
}

export default async function AdminPage() {
  const { profile } = await getViewer();
  if (profile?.role !== "admin") redirect("/login?next=/admin");
  const pending = await getPendingWorkshops();
  return (
    <div style={{ paddingBottom: 60 }}>
      <h1 className="page">Review queue</h1>
      <p className="tag">{pending.length} listing{pending.length === 1 ? "" : "s"} waiting. Check each one against the studio&apos;s own post before approving.</p>
      {pending.length === 0 && <div className="empty">Nothing to review right now.</div>}
      <div className="cards" style={{ marginTop: 16 }}>
        {pending.map((w) => (
          <WorkshopCard key={w.id} w={w}>
            <form action={review} style={{ display: "flex", gap: 6 }}>
              <input type="hidden" name="id" value={w.id} />
              <button className="btn ghost" name="decision" value="reject" type="submit">Reject</button>
              <button className="btn" name="decision" value="approve" type="submit">Approve</button>
            </form>
          </WorkshopCard>
        ))}
      </div>
    </div>
  );
}
