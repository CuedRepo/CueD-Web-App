import Link from "next/link";
import { requireStudioPage } from "@/lib/dashboard";
import { getTeachers } from "@/lib/data";
import { listHalls } from "@/lib/halls";
import { getPaymentInfo, listRegularClasses, waitingEnrollmentCount } from "@/lib/regulars-server";
import { AGE_GROUPS, ENDING_SOON_DAYS, REGULAR_MAX, batchEndsIn, canTakePayments, nextBatchDates, slotDays, type RegularClass } from "@/lib/regulars";
import { WEEKDAYS, fmtClock, todayIst } from "@/lib/venues";
import { fmtINR, fmtShort } from "@/lib/format";
import { PendingButton } from "@/components/PendingButton";
import { RegularClassForm } from "@/components/RegularClassForm";
import { RegularsSubnav } from "./subnav";
import { removeClass, setClassStatus } from "./actions";

export const dynamic = "force-dynamic";
export const metadata = { title: "Regulars · Dashboard · cueD" };

const SAVED: Record<string, string> = {
  added: "Class added. Dancers can see it under Regulars.", class: "Class saved.", active: "Class is open for joining again.",
  full: "Marked full. Dancers still see it but can't join.", paused: "Paused. Dancers no longer see this class.", removed: "Class deleted.",
};
const STATUS: Record<RegularClass["status"], [string, string]> = { active: ["Open", "live"], full: ["Full", "due"], paused: ["Paused", "off"] };

/** "Mon, Wed · 7 PM" (or each time when they differ). */
function when(c: RegularClass) {
  const starts = [...new Set(c.slots.map((s) => s.starts))];
  return starts.length === 1 ? `${slotDays(c.slots)} · ${fmtClock(starts[0])}` : c.slots.map((s) => `${WEEKDAYS[s.weekday]} ${fmtClock(s.starts)}`).join(", ");
}

/** Regulars tab: the studio's weekly classes. Join requests are on the next page. */
export default async function RegularsTab({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const sp = await searchParams;
  const { studioId, db } = await requireStudioPage();
  const [classes, teachers, halls, pay, waiting] = await Promise.all([
    listRegularClasses(db, studioId), getTeachers(studioId), listHalls(db, studioId, { activeOnly: true }),
    getPaymentInfo(db, studioId), waitingEnrollmentCount(db, studioId),
  ]);
  if (!classes) return <div className="panel" style={{ marginTop: 20 }}><p>Regulars need migration 0038 in Supabase first.</p></div>;
  const tPick = teachers.map((t) => ({ id: t.id, name: t.name }));
  const hPick = (halls ?? []).map((h) => ({ id: h.id, name: h.name }));
  const teacherName = (c: RegularClass) => teachers.find((t) => t.id === c.teacher_id)?.name ?? c.teacher_name;
  const hallName = (c: RegularClass) => hPick.find((h) => h.id === c.hall_id)?.name;
  const today = todayIst();
  const nextLink = (c: RegularClass) => `/dashboard/regulars?repeat=${c.id}#add`;
  // "Run next batch": the Add form starts as a copy of that class, with the next batch's dates.
  const source = sp.repeat ? classes.find((c) => c.id === sp.repeat) : undefined;
  const dates = source ? nextBatchDates(source, today) : null;
  const copy = source && dates ? { ...source, ...dates } : undefined;
  // Fixed batches ending within a week, or ended, that aren't paused: time to run the next one.
  const ending = classes.filter((c) => { const n = batchEndsIn(c, today); return n != null && n <= ENDING_SOON_DAYS && c.status !== "paused"; });

  return (
    <>
      <RegularsSubnav on="classes" waiting={waiting} />
      <div className="sechead" style={{ marginTop: 16 }} id="classes"><h2>Regular classes</h2><span>{classes.length} / {REGULAR_MAX}</span></div>
      <p className="fine" style={{ marginBottom: 12 }}>Your weekly batches. Dancers find them under Regulars, pick a plan, and pay you directly by UPI or bank transfer. You confirm each payment under Join requests.</p>
      {!canTakePayments(pay) && (
        <div className="panel" role="note" style={{ marginBottom: 12, borderColor: "var(--warm)" }}>
          <b>Add your UPI or bank details</b> so dancers can pay you. Until then your classes only show &ldquo;Enquire on WhatsApp&rdquo; (free trials still work).{" "}
          <Link href="/studio#payment">Add payment details →</Link>
        </div>
      )}
      {sp.saved && <p className="ok" role="status">{SAVED[sp.saved] ?? "Saved."}</p>}
      {sp.err && <p className="err" role="alert">{sp.err}</p>}
      {ending.length > 0 && !copy && (
        <div className="panel" role="note" style={{ marginBottom: 12 }}>
          <b>{ending.length === 1 ? "A batch is ending" : `${ending.length} batches are ending`}</b>
          <ul style={{ margin: "6px 0 0", paddingLeft: 18 }}>
            {ending.map((c) => {
              const n = batchEndsIn(c, today)!;
              return <li key={c.id}>{c.title}: {n < 0 ? `ended ${fmtShort(c.ends_on!)}` : n === 0 ? "ends today" : `ends ${fmtShort(c.ends_on!)}`} · <Link href={nextLink(c)}>Run next batch →</Link></li>;
            })}
          </ul>
        </div>
      )}
      <div className="hallist">
        {classes.map((c) => {
          const [label, tone] = STATUS[c.status];
          const by = teacherName(c);
          const endsIn = batchEndsIn(c, today);
          return (
            <details key={c.id} className="panel hallcard" id={`c-${c.id}`} open={sp.class === c.id}>
              <summary>
                <span className="hallname"><b>{c.title}</b>
                  <small>{[when(c), `${fmtINR(c.price_monthly_inr)}/month`, by, hallName(c), c.level, AGE_GROUPS[c.age_group]].filter(Boolean).join(" · ")}</small></span>
                {endsIn != null && <span className={`pill ${endsIn < 0 ? "off" : endsIn <= ENDING_SOON_DAYS ? "due" : "live"}`}>{endsIn < 0 ? "Ended" : "Ends"} {fmtShort(c.ends_on!)}</span>}
                <span className={`pill ${tone}`}>{label}</span>
              </summary>
              <div className="row" style={{ margin: "12px 0" }}>
                {(["active", "full", "paused"] as const).filter((s) => s !== c.status).map((s) => (
                  <form key={s} action={setClassStatus}><input type="hidden" name="id" value={c.id} /><input type="hidden" name="status" value={s} />
                    <PendingButton className="btn ghost sm">{s === "active" ? "Open for joining" : s === "full" ? "Mark full" : "Pause (hide)"}</PendingButton></form>
                ))}
                {c.ends_on && <Link className="btn sm" href={nextLink(c)}>Run next batch</Link>}
              </div>
              <h3 className="formhead">Edit class</h3>
              <RegularClassForm c={c} teachers={tPick} halls={hPick} others={classes} prefix={`c-${c.id}`} />
              <form action={removeClass} className="row" style={{ marginTop: 12 }}><input type="hidden" name="id" value={c.id} />
                <label className="row fine"><input type="checkbox" name="confirm" value="yes" required /> Delete {c.title}</label>
                <PendingButton className="btn ghost sm" pendingText="Deleting…">Delete class</PendingButton>
                <span className="fine">Classes with join requests can&apos;t be deleted: pause them instead.</span></form>
            </details>
          );
        })}
        {classes.length < REGULAR_MAX ? (
          <details className="panel" open={classes.length === 0 || sp.add === "1" || !!copy} id="add">
            <summary><b>{copy ? `Next batch of ${copy.title}` : "+ Add a class"}</b></summary>
            {copy && <p className="ok" style={{ marginTop: 12 }} role="status">Filled in from {copy.title}, with the next batch&apos;s dates ({fmtShort(copy.starts_on!)} to {fmtShort(copy.ends_on!)}). Change anything, then add it. It&apos;s saved as a new class, so each batch keeps its own join requests. <Link href="/dashboard/regulars#add">Start blank instead</Link></p>}
            <div style={{ marginTop: 12 }}><RegularClassForm key={copy?.id ?? "new"} from={copy} teachers={tPick} halls={hPick} others={classes} prefix="new-class" /></div>
          </details>
        ) : <p className="fine">You have the most classes a studio can list ({REGULAR_MAX}).{copy ? " Delete a batch that has ended to run the next one." : ""}</p>}
      </div>
    </>
  );
}
