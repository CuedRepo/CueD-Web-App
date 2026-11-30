import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { getStudioWorkshops } from "@/lib/data";
import { requireStudioAction, requireStudioPage } from "@/lib/dashboard";
import { fmtDay, istDay } from "@/lib/format";
import { PendingButton } from "@/components/PendingButton";
import { parseCouponForm } from "@/lib/coupon-input";
import { couponStatus, offerText } from "@/lib/coupons";

export const dynamic = "force-dynamic";
export const metadata = { title: "Coupons · Dashboard · cueD" };

/** Creates a coupon for this studio (the studio comes from the login, never from the form). */
async function createCoupon(formData: FormData) {
  "use server";
  const { db: supabase, userId, studioId } = await requireStudioAction();
  const { data: own } = await supabase.from("workshops").select("id").eq("studio_id", studioId);
  const parsed = parseCouponForm(formData, (own ?? []).map((w) => w.id as string));
  if (!parsed.ok) redirect(`/dashboard/coupons?coupon_err=${encodeURIComponent(parsed.error)}`);
  const { error } = await supabase.from("coupons").insert({ ...parsed.row, studio_id: studioId, created_by: userId });
  revalidatePath("/dashboard", "layout");
  if (error) redirect(`/dashboard/coupons?coupon_err=${encodeURIComponent(error.code === "23505" ? "You already have a code with that name." : "Couldn't save the code. Try again.")}`);
  redirect("/dashboard/coupons?coupon=added");
}

/** Pauses or resumes a coupon, or deletes one that has never been used (row-level security refuses used ones). */
async function changeCoupon(formData: FormData) {
  "use server";
  const { db: supabase, studioId } = await requireStudioAction();
  const id = String(formData.get("id") ?? "");
  const op = String(formData.get("op") ?? "");
  if (op === "delete") {
    const { count } = await supabase.from("coupon_redemptions").select("id", { count: "exact", head: true }).eq("coupon_id", id);
    if (count) redirect(`/dashboard/coupons?coupon_err=${encodeURIComponent("A used code can't be deleted. Pause it instead.")}`);
    const { data: gone, error } = await supabase.from("coupons").delete().eq("id", id).eq("studio_id", studioId).select("id");
    if (error || !gone?.length) redirect(`/dashboard/coupons?coupon_err=${encodeURIComponent("Couldn't delete that code. Try again, or pause it instead.")}`);
  } else {
    const { data: changed, error } = await supabase.from("coupons").update({ active: op === "resume" }).eq("id", id).eq("studio_id", studioId).select("id");
    if (error || !changed?.length) redirect(`/dashboard/coupons?coupon_err=${encodeURIComponent("Couldn't change that code. Try again.")}`);
  }
  revalidatePath("/dashboard", "layout");
  redirect(`/dashboard/coupons?coupon=${op === "delete" ? "deleted" : op === "resume" ? "resumed" : "paused"}`);
}

type CouponRow = {
  id: string; code: string; kind: string; value: number; max_discount_inr: number | null; min_order_inr: number | null;
  valid_from: string | null; valid_until: string | null; max_uses: number | null; max_uses_per_email: number | null;
  workshop_ids: string[] | null; active: boolean; created_at: string;
};

const COUPON_OK: Record<string, string> = { added: "Code created. Share it with your dancers.", paused: "Code paused.", resumed: "Code is live again.", deleted: "Code deleted." };

/** Coupons tab: this studio's codes, how much each has been used (confirmed bookings only), and a form for a new one. */
export default async function CouponsTab({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const sp = await searchParams;
  const { studioId, db: sbc } = await requireStudioPage();
  const [workshops, { data: couponData }, { data: redemptionData }] = await Promise.all([
    getStudioWorkshops(studioId),
    sbc.from("coupons").select("id, code, kind, value, max_discount_inr, min_order_inr, valid_from, valid_until, max_uses, max_uses_per_email, workshop_ids, active, created_at").eq("studio_id", studioId).order("created_at", { ascending: false }),
    sbc.from("coupon_redemptions").select("coupon_id, discount_inr"),
  ]);
  const coupons = (couponData ?? []) as CouponRow[];
  const uses = new Map<string, { n: number; inr: number }>();
  for (const r of redemptionData ?? []) {
    const u = uses.get(r.coupon_id as string) ?? { n: 0, inr: 0 };
    uses.set(r.coupon_id as string, { n: u.n + 1, inr: u.inr + (r.discount_inr as number) });
  }
  const upcomingLive = workshops.filter((w) => w.status === "approved" && Date.parse(w.starts_at) > Date.now());
  const istDate = (iso: string | null) => (iso ? fmtDay(istDay(iso)) : null);
  return (
    <>
        <div className="sechead" style={{ marginTop: 20 }} id="coupons"><h2>Coupons</h2><span>you fund your own discounts</span></div>
        {sp.coupon && <p className="ok" role="status">{COUPON_OK[sp.coupon] ?? "Saved."}</p>}
        {sp.coupon_err && <p className="err" role="alert">{sp.coupon_err}</p>}
        {coupons.length > 0 && (
          <div className="tablewrap" style={{ marginTop: 0 }}>
            <table>
              <thead><tr><th>Code</th><th>Offer</th><th>Valid</th><th>Used</th><th>Given</th><th></th></tr></thead>
              <tbody>
                {coupons.map((c) => {
                  const u = uses.get(c.id) ?? { n: 0, inr: 0 };
                  const st = couponStatus(c);
                  return (
                    <tr key={c.id}>
                      <td><b className="mono-code" style={{ fontSize: 15 }}>{c.code}</b><span className="sub">{c.workshop_ids?.length ? `${c.workshop_ids.length} workshop${c.workshop_ids.length === 1 ? "" : "s"}` : "All workshops"}</span></td>
                      <td>{offerText(c)}<span className="sub">{c.max_uses_per_email ? `${c.max_uses_per_email} per person` : "No per-person limit"}</span></td>
                      <td>{istDate(c.valid_from) ?? "Now"} → {istDate(c.valid_until) ?? "no end"}</td>
                      <td>{u.n}{c.max_uses ? ` / ${c.max_uses}` : ""}</td>
                      <td>₹{u.inr.toLocaleString("en-IN")}</td>
                      <td>
                        <div className="row">
                          <span className={st.live ? "pill live" : "pill off"}>{st.label}</span>
                          <form action={changeCoupon}><input type="hidden" name="id" value={c.id} /><input type="hidden" name="op" value={c.active ? "pause" : "resume"} /><PendingButton className="btn ghost">{c.active ? "Pause" : "Resume"}</PendingButton></form>
                          {u.n === 0 && <form action={changeCoupon}><input type="hidden" name="id" value={c.id} /><input type="hidden" name="op" value="delete" /><PendingButton className="btn ghost" pendingText="Deleting…">Delete</PendingButton></form>}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
        <details className="panel" open={coupons.length === 0 || !!sp.coupon_err} style={{ marginTop: 12 }}>
          <summary><b>+ New code</b></summary>
          <form action={createCoupon} className="coupongrid" style={{ marginTop: 12 }}>
            <label className="field">Code<input id="cp-code" name="code" required minLength={3} maxLength={20} placeholder="DANCE20" autoCapitalize="characters" style={{ textTransform: "uppercase" }} /></label>
            <label className="field">Type<select id="cp-kind" name="kind" defaultValue="percent"><option value="percent">% off</option><option value="flat">₹ off</option></select></label>
            <label className="field">How much off<input id="cp-value" name="value" type="number" required min="1" inputMode="numeric" placeholder="20" /></label>
            <label className="field">Max discount ₹ (for % off)<input id="cp-cap" name="max_discount_inr" type="number" min="1" inputMode="numeric" placeholder="150" /></label>
            <label className="field">Minimum price ₹<input id="cp-min" name="min_order_inr" type="number" min="0" inputMode="numeric" placeholder="optional" /></label>
            <label className="field">Starts<input id="cp-from" name="valid_from" type="date" /></label>
            <label className="field">Ends<input id="cp-until" name="valid_until" type="date" /></label>
            <label className="field">Total uses<input id="cp-uses" name="max_uses" type="number" min="1" inputMode="numeric" placeholder="no limit" /></label>
            <label className="field">Uses per person<input id="cp-per" name="max_uses_per_email" type="number" min="1" inputMode="numeric" defaultValue={1} /></label>
            <fieldset className="field w4" style={{ border: 0, padding: 0, margin: 0 }}>
              <legend style={{ marginBottom: 6 }}>Works on</legend>
              <div className="row">
                <label className="row" style={{ fontWeight: 500, color: "var(--ink)" }}><input type="radio" name="scope" value="all" defaultChecked /> All my workshops</label>
                <label className="row" style={{ fontWeight: 500, color: "var(--ink)" }}><input type="radio" name="scope" value="some" /> Only these:</label>
              </div>
              {upcomingLive.length > 0 && (
                <div className="wspick" style={{ marginTop: 8 }}>
                  {upcomingLive.map((w) => <label key={w.id}><input type="checkbox" name="workshop_ids" value={w.id} />{fmtDay(istDay(w.starts_at))} · {w.choreographer_name}{w.song ? ` · ${w.song}` : ""}</label>)}
                </div>
              )}
            </fieldset>
            <p className="fine w4">Dancers type the code when booking. One code per booking. A code counts as used only when the booking is confirmed. Leave dates empty to start now with no end.</p>
            <div className="row w4"><PendingButton>Create code</PendingButton></div>
          </form>
        </details>
    </>
  );
}
