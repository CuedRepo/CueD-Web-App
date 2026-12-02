import Link from "next/link";
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { requireArtistAction, requireArtistPage } from "@/lib/artist-auth";
import { listArtistRequests, withdrawRequest } from "@/lib/requests-server";
import { STATUS_LABEL } from "@/lib/requests";
import { fmtDay, fmtRange, istDay } from "@/lib/format";
import { PendingButton } from "@/components/PendingButton";

export const dynamic = "force-dynamic";
export const metadata = { title: "Requests · Artist · cueD" };

async function withdraw(formData: FormData) {
  "use server";
  const { db } = await requireArtistAction();
  const r = await withdrawRequest(db, String(formData.get("id") ?? ""));
  revalidatePath("/artist", "layout");
  redirect("error" in r ? `/artist/requests?err=${encodeURIComponent(r.error)}` : "/artist/requests?withdrawn=1");
}

/** The artist's workshop requests with where each stands. Pending ones can be withdrawn. */
export default async function ArtistRequests({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const sp = await searchParams;
  const { artist, db } = await requireArtistPage("/artist/requests");
  const list = await listArtistRequests(db, artist.id);
  return (
    <>
      <div className="sechead" style={{ marginTop: 20 }}><h2>Your requests</h2><span>{list.filter((r) => r.status === "pending").length} waiting</span></div>
      {sp.withdrawn && <p className="ok" role="status">Request withdrawn.</p>}
      {sp.err && <p className="err" role="alert">{sp.err}</p>}
      {list.length === 0 ? (
        <p className="fine">No requests yet. Find a free hall on <Link href="/artist/venues">Venues</Link> and ask a studio to run a workshop with you.</p>
      ) : (
        <div className="tablewrap" style={{ marginTop: 0 }}>
          <table>
            <thead><tr><th>When</th><th>Studio</th><th>Workshop</th><th>Status</th></tr></thead>
            <tbody>
              {list.map((r) => {
                const [label, tone] = STATUS_LABEL[r.status];
                return (
                  <tr key={r.id}>
                    <td>{fmtDay(istDay(r.starts_at))}<span className="sub">{fmtRange(r.starts_at, r.duration_minutes)}</span></td>
                    <td>{r.studio ? <Link href={`/studios/${r.studio.slug}`}>{r.studio.name}</Link> : "–"}<span className="sub">{r.hall?.name}</span></td>
                    <td>{r.song ? <b>{r.song}</b> : <span className="sub">No song yet</span>}<span className="sub">{[r.suggested_price_inr != null ? `₹${r.suggested_price_inr}` : null, r.max_slots ? `${r.max_slots} slots` : null].filter(Boolean).join(" · ")}</span></td>
                    <td>
                      <span className={`pill ${tone}`}>{label}</span>
                      {r.status === "declined" && r.studio_reply && <span className="sub">&ldquo;{r.studio_reply}&rdquo;</span>}
                      {r.status === "pending" && (
                        <form action={withdraw} style={{ marginTop: 6 }}><input type="hidden" name="id" value={r.id} /><PendingButton className="btn ghost sm" pendingText="Withdrawing…">Withdraw</PendingButton></form>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </>
  );
}
