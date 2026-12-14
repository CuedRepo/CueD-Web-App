import Link from "next/link";
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { getStudioPastWorkshops, getStudioWorkshops } from "@/lib/data";
import { requireStudioAction, requireStudioPage } from "@/lib/dashboard";
import { registrationCounts } from "@/lib/studio-stats";
import { fmtDay, fmtRange, istDay, workshopLine } from "@/lib/format";
import { gradient } from "@/lib/styles";
import { getSplits, parseSharePercent, saveDefaultShare } from "@/lib/earnings";
import { PendingButton } from "@/components/PendingButton";
import { KeepForm } from "@/components/KeepForm";
import { StatusPill } from "@/components/StatusPill";
import { bookingState } from "@/lib/booking-status";
import type { Workshop } from "@/lib/types";

/** Ended workshops (dancers see "Class is over", or they've left the site): they go under the Over tab. */
const isOver = (w: Workshop, now: number) => { const s = bookingState(w, now); return s === "over" || s === "removed"; };

/** Live & upcoming | Over, under the Workshops tab. */
function WorkshopsSubnav({ on, over }: { on: "live" | "over"; over: number }) {
  return (
    <nav className="seg small" aria-label="Workshops" style={{ maxWidth: 360, marginTop: 20 }}>
      <Link href="/dashboard/workshops" aria-selected={on === "live"} aria-current={on === "live" ? "page" : undefined}>Live &amp; upcoming</Link>
      <Link href="/dashboard/workshops?view=over" aria-selected={on === "over"} aria-current={on === "over" ? "page" : undefined}>
        Over{over > 0 && <span className="tabbadge tabcount" aria-label={`, ${over}`}>{over}</span>}
      </Link>
    </nav>
  );
}

export const dynamic = "force-dynamic";
export const metadata = { title: "Workshops · Dashboard · cueD" };

/** Saves spots filled and capacity from the table. A problem shows next to the row (KeepForm), keeping the numbers. */
async function updateSpots(formData: FormData): Promise<{ error: string } | undefined> {
  "use server";
  const { db, studioId } = await requireStudioAction();
  const filled = Math.max(0, Math.floor(Number(formData.get("seats_filled")) || 0));
  const capRaw = String(formData.get("capacity") ?? "").trim();
  const capacity = capRaw === "" ? null : Math.max(1, Math.floor(Number(capRaw)) || 1);
  // Same rule as the New/Edit form: never more spots filled than there are spots.
  if (capacity != null && filled > capacity) return { error: "Filled can't be more than capacity." };
  const { data, error } = await db.from("workshops").update({ seats_filled: filled, capacity })
    .eq("id", String(formData.get("id"))).eq("studio_id", studioId).select("id");
  if (error || !data?.length) return { error: "Couldn't save that. Try again." };
  revalidatePath("/");
  redirect("/dashboard/workshops?spots=1");
}

/** Hides a workshop from dancers, or shows it again. */
async function setVisibility(formData: FormData) {
  "use server";
  const { db, studioId } = await requireStudioAction();
  const status = formData.get("status") === "approved" ? "approved" : "rejected";
  const { error } = await db.from("workshops").update({ status }).eq("id", String(formData.get("id"))).eq("studio_id", studioId);
  revalidatePath("/");
  redirect(error ? "/dashboard/workshops?err=spots" : `/dashboard/workshops?${status === "approved" ? "shown" : "hidden"}=1`);
}

/** The studio's default artist share (the studio gets the rest). Workshops can override it in their edit form. */
async function setDefaultSplit(formData: FormData): Promise<{ error: string } | undefined> {
  "use server";
  const { db, studioId } = await requireStudioAction();
  const share = parseSharePercent(formData.get("artist_share_percent"));
  if (share === null || share === false) return { error: "Enter the artist's share as a whole number from 0 to 100." };
  const err = await saveDefaultShare(db, studioId, share);
  if (err) return { error: err };
  revalidatePath("/dashboard", "layout");
  redirect("/dashboard/workshops?split=1#split");
}

/**
 * Workshops tab. "Live & upcoming": the workshops still to happen (or on now), where spots, visibility and details are
 * changed. "Over": workshops that have ended, newest first, read-only with their registrations.
 */
export default async function WorkshopsTab({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const sp = await searchParams;
  const { studioId, db } = await requireStudioPage();
  const now = Date.now();
  const [recent, past] = await Promise.all([getStudioWorkshops(studioId, 2), getStudioPastWorkshops(studioId)]);
  const workshops = recent.filter((w) => !isOver(w, now));
  const over = past.filter((w) => isOver(w, now));
  if (sp.view === "over") return <OverList studioId={studioId} db={db} over={over} />;
  const [counts, splits] = await Promise.all([registrationCounts(db, studioId, workshops.map((w) => w.id)), getSplits(db, studioId)]);
  return (
    <>
      <WorkshopsSubnav on="live" over={over.length} />
      <div className="sechead" style={{ marginTop: 20 }} id="workshops"><h2>Live &amp; upcoming</h2>
        {sp.spots && <span className="ok">Spots saved</span>}{sp.hidden && <span className="ok">Hidden from dancers</span>}{sp.shown && <span className="ok">Live again</span>}
        {sp.err && <span className="err" role="alert">Couldn&apos;t save that. Try again.</span>}</div>
      {sp.added && <p className="ok">Published · it&apos;s live on Workshops</p>}
      {sp.edited && <p className="ok">Workshop updated</p>}
      {sp.request_err && <p className="err" role="alert">The workshop is live, but the request couldn&apos;t be marked accepted: {sp.request_err}</p>}
      <div className="tablewrap" style={{ marginTop: 0 }}>
        <table>
          <thead><tr><th>When</th><th>Workshop</th><th>Interested</th><th>Filled / capacity</th><th></th></tr></thead>
          <tbody>
            {workshops.map((w) => (
              <tr key={w.id}>
                <td>{fmtDay(istDay(w.starts_at))}<span className="sub">{fmtRange(w.starts_at, w.duration_minutes)}</span></td>
                <td><span className="swatch" style={{ background: gradient(w.choreographer_name) }} /><b>{w.choreographer_name}</b><span className="sub">{workshopLine(w)}</span>
                  <span className="sub">Split: artist {splits.overrides.get(w.id) ?? splits.defaultShare}%{splits.overrides.has(w.id) ? "" : " (default)"}</span></td>
                <td>♥ {w.interested} {w.trending && <span className="pill trend">Trending</span>}</td>
                <td>
                  <KeepForm action={updateSpots} className="seat" errorClassName="err fine">
                    <input type="hidden" name="id" value={w.id} />
                    <input id={`filled-${w.id}`} name="seats_filled" type="number" min="0" defaultValue={w.seats_filled} aria-label="Spots filled" />/
                    <input id={`cap-${w.id}`} name="capacity" type="number" min="1" defaultValue={w.capacity ?? ""} aria-label="Capacity" />
                    <button type="submit">Save</button>
                  </KeepForm>
                </td>
                <td>
                  <div className="row">
                    <StatusPill w={w} />
                    <Link className="btn ghost" href={`/dashboard/registrations?w=${w.id}`}>View registrations ({counts.get(w.id) ?? 0})</Link>
                    <Link className="btn ghost" href={`/submit?id=${w.id}`}>Edit</Link>
                    <form action={setVisibility}>
                      <input type="hidden" name="id" value={w.id} />
                      {/* The new status rides in a hidden field: a submit button's own name/value is not sent by this form. */}
                      <input type="hidden" name="status" value={w.status === "approved" ? "rejected" : "approved"} />
                      <button className="btn ghost" type="submit">{w.status === "approved" ? "Hide" : "Show"}</button>
                    </form>
                  </div>
                </td>
              </tr>
            ))}
            {workshops.length === 0 && <tr><td colSpan={5} className="sub">No live or upcoming workshops. <Link href="/submit">Publish one</Link>{over.length > 0 && <> or see the ones that are <Link href="/dashboard/workshops?view=over">over</Link></>}.</td></tr>}
          </tbody>
        </table>
      </div>

      <section className="panel splitset" id="split" aria-labelledby="split-h">
        <h2 id="split-h" className="formhead">Earnings split</h2>
        <p className="fine">Your default artist/studio split. Each workshop can override it. Private to you.</p>
        {sp.split && <p className="ok" role="status">Default split saved.</p>}
        {!splits.ready && <p className="err">The earnings split needs migration 0020 before it can be saved.</p>}
        <KeepForm action={setDefaultSplit} className="row">
          <label className="field">Artist share %<input id="artist_share_percent" name="artist_share_percent" type="number" min="0" max="100" step="1" required inputMode="numeric" defaultValue={splits.defaultShare} /></label>
          <span className="fine splitnote">Studio gets the rest (now {100 - splits.defaultShare}%).</span>
          <PendingButton pendingText="Saving…">Save default</PendingButton>
        </KeepForm>
      </section>
    </>
  );
}

/** The Over tab: ended workshops, newest first, with what they drew and a link to their registrations. Nothing to edit. */
async function OverList({ studioId, db, over }: { studioId: string; db: Parameters<typeof registrationCounts>[0]; over: Workshop[] }) {
  const counts = await registrationCounts(db, studioId, over.map((w) => w.id));
  return (
    <>
      <WorkshopsSubnav on="over" over={over.length} />
      <div className="sechead" style={{ marginTop: 20 }} id="workshops"><h2>Over</h2><span className="sub">Your last {over.length === 100 ? "100 " : ""}workshops that have ended, newest first.</span></div>
      <div className="tablewrap" style={{ marginTop: 0 }}>
        <table>
          <thead><tr><th>When</th><th>Workshop</th><th>Interested</th><th>Filled / capacity</th><th></th></tr></thead>
          <tbody>
            {over.map((w) => (
              <tr key={w.id}>
                <td>{fmtDay(istDay(w.starts_at))}<span className="sub">{fmtRange(w.starts_at, w.duration_minutes)}</span></td>
                <td><span className="swatch" style={{ background: gradient(w.choreographer_name) }} /><b>{w.choreographer_name}</b><span className="sub">{workshopLine(w)}</span></td>
                <td>♥ {w.interested}</td>
                <td>{w.seats_filled}{w.capacity ? ` / ${w.capacity}` : ""}</td>
                <td>
                  <div className="row">
                    {w.status !== "approved" && <span className="pill off">Was hidden</span>}
                    <Link className="btn ghost" href={`/dashboard/registrations?w=${w.id}`}>View registrations ({counts.get(w.id) ?? 0})</Link>
                  </div>
                </td>
              </tr>
            ))}
            {over.length === 0 && <tr><td colSpan={5} className="sub">Nothing here yet. Workshops move here once they end.</td></tr>}
          </tbody>
        </table>
      </div>
    </>
  );
}
