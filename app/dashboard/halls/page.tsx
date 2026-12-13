import { requireStudioPage } from "@/lib/dashboard";
import { hallWindows, listBlocks, listHalls } from "@/lib/halls";
import { FACILITIES } from "@/lib/facilities";
import { fmtDay, istDay } from "@/lib/format";
import { HALL_MAX, hoursSummary, isWholeDays, todayIst, windowRange, type DayWindows } from "@/lib/venues";
import { gradient } from "@/lib/styles";
import { MediaUpload } from "@/components/MediaUpload";
import { PendingButton } from "@/components/PendingButton";
import { KeepForm } from "@/components/KeepForm";
import { HoursEditor } from "@/components/HoursEditor";
import type { HallBlock, StudioHall } from "@/lib/types";
import { addBlock, removeBlock, removeHall, saveHall, setHallActive } from "./actions";

export const dynamic = "force-dynamic";
export const metadata = { title: "Halls · Dashboard · cueD" };

const SAVED: Record<string, string> = {
  added: "Hall added. Set its weekly hours below so artists can see when it's free.", hall: "Hall saved.", hours: "Hours saved.",
  blocked: "Time blocked.", unblocked: "Block removed.", on: "Hall is visible to artists again.", off: "Hall hidden from artists.", removed: "Hall removed.",
};

const fmtTime = (iso: string) => new Date(iso).toLocaleTimeString("en-IN", { timeZone: "Asia/Kolkata", hour: "numeric", minute: "2-digit" }).replace(":00", "").toUpperCase();

/** "Sat 7 Dec, whole day", "Sat 7 Dec – Mon 9 Dec", or "Sat 7 Dec, 2 PM – 4 PM". */
function blockLabel(b: HallBlock) {
  if (isWholeDays(b)) {
    const first = istDay(b.starts_at), last = istDay(new Date(Date.parse(b.ends_at) - 1));
    return first === last ? `${fmtDay(first)}, whole day` : `${fmtDay(first)} – ${fmtDay(last)}`;
  }
  return `${fmtDay(istDay(b.starts_at))}, ${fmtTime(b.starts_at)} – ${fmtTime(b.ends_at)}`;
}

function HallFields({ h, prefix }: { h?: StudioHall; prefix: string }) {
  return (
    <>
      {h && <input type="hidden" name="id" value={h.id} />}
      <label className="field w2">Name<input id={`${prefix}-name`} name="name" required maxLength={60} placeholder="Hall A, Big studio…" defaultValue={h?.name ?? ""} /></label>
      <label className="field">Capacity (people)<input id={`${prefix}-cap`} name="capacity_people" type="number" min={1} max={500} inputMode="numeric" defaultValue={h?.capacity_people ?? ""} /></label>
      <label className="field">Size (sq ft)<input id={`${prefix}-size`} name="size_sqft" type="number" min={1} max={100000} inputMode="numeric" defaultValue={h?.size_sqft ?? ""} /></label>
      <label className="field w2">Floor<input id={`${prefix}-floor`} name="floor" maxLength={60} placeholder="Wooden sprung floor" defaultValue={h?.floor ?? ""} /></label>
      <label className="field w2">Notes<input id={`${prefix}-notes`} name="notes" maxLength={300} placeholder="Mirrors on two walls, speaker provided" defaultValue={h?.notes ?? ""} /></label>
      <fieldset className="field w4" style={{ border: 0, padding: 0, margin: 0 }}><legend style={{ marginBottom: 6 }}>Facilities</legend>
        <div className="facpick">
          {FACILITIES.map((f) => (
            <label key={f.key}><input type="checkbox" name="facilities" value={f.key} defaultChecked={h?.facilities.includes(f.key)} /><span aria-hidden="true">{f.icon}</span>{f.label}</label>
          ))}
        </div>
      </fieldset>
      <div className="w4"><MediaUpload kind="photo" name="photo_url" label="Photo" defaultUrl={h?.photo_url} hint="Optional. A photo of the hall, JPG, PNG or WebP." /></div>
      {h && <label className="row w4 fine"><input type="checkbox" name="active" defaultChecked={h.active} /> Show this hall to artists</label>}
    </>
  );
}

/** The next 7 days of free windows, exactly as artists will see them. */
function Preview({ days }: { days: DayWindows[] }) {
  return (
    <ul className="freestrip" aria-label="Free times in the next 7 days">
      {days.map((d) => (
        <li key={d.day}>
          <b>{fmtDay(d.day)}</b>
          {d.windows.length ? d.windows.map((w) => <span key={w.start} className="freechip">{windowRange(w)} free</span>) : <span className="sub">No free time</span>}
        </li>
      ))}
    </ul>
  );
}

/** Halls tab: the studio's halls, their weekly hours, blocked dates, and a preview of what artists will see. */
export default async function HallsTab({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const sp = await searchParams;
  const { studioId, db } = await requireStudioPage();
  const halls = await listHalls(db, studioId);
  if (!halls) {
    return <div className="panel" style={{ marginTop: 20 }}><p>Halls need migration 0024 in Supabase first.</p></div>;
  }
  const [blocks, windows] = await Promise.all([listBlocks(db, halls.map((h) => h.id)), hallWindows(db, halls.filter((h) => h.active), todayIst(), 7)]);
  return (
    <>
      <div className="sechead" style={{ marginTop: 20 }} id="halls"><h2>Halls</h2><span>{halls.length} / {HALL_MAX}</span></div>
      <p className="fine" style={{ marginBottom: 12 }}>Add the halls you rent out and when they&apos;re open. Approved artists see the free times and can send you a workshop request. Nothing gets booked without you.</p>
      {sp.saved && <p className="ok" role="status">{SAVED[sp.saved] ?? "Saved."}</p>}
      {sp.err && <p className="err" role="alert">{sp.err}</p>}
      <div className="hallist">
        {halls.map((h) => {
          const own = blocks.filter((b) => b.hall_id === h.id);
          return (
            <details key={h.id} className="panel hallcard" id={`hall-${h.id}`} open={sp.hall === h.id || halls.length === 1}>
              <summary>
                {h.photo_url
                  // eslint-disable-next-line @next/next/no-img-element
                  ? <img className="hallthumb" src={h.photo_url} alt="" width={56} height={56} loading="lazy" />
                  : <span className="hallthumb" style={{ background: gradient(h.name) }} aria-hidden="true" />}
                <span className="hallname"><b>{h.name}</b><small>{[h.capacity_people ? `${h.capacity_people} people` : null, h.size_sqft ? `${h.size_sqft.toLocaleString("en-IN")} sq ft` : null, hoursSummary(h.hours)].filter(Boolean).join(" · ")}</small></span>
                <span className={h.active ? "pill live" : "pill off"}>{h.active ? "Visible" : "Hidden"}</span>
              </summary>

              <h3 className="formhead">Next 7 days, as artists see it</h3>
              {h.active ? <Preview days={windows.get(h.id) ?? []} /> : <p className="fine">Hidden from artists. Turn on &ldquo;Show this hall to artists&rdquo; to list it.</p>}

              <h3 className="formhead">Weekly hours</h3>
              <HoursEditor hallId={h.id} initial={h.hours} />

              <h3 className="formhead">Blocked dates</h3>
              <p className="fine">Holidays, private classes, maintenance. Artists only see these times as busy; the reason stays with you.</p>
              {own.length > 0 && (
                <ul className="blocklist">
                  {own.map((b) => (
                    <li key={b.id}>
                      <span><b>{blockLabel(b)}</b>{b.reason ? <span className="sub">{b.reason}</span> : null}</span>
                      <form action={removeBlock}><input type="hidden" name="hall_id" value={h.id} /><input type="hidden" name="block_id" value={b.id} /><PendingButton className="btn ghost sm" pendingText="Removing…">Remove</PendingButton></form>
                    </li>
                  ))}
                </ul>
              )}
              <KeepForm action={addBlock} className="grid blockform" errorClassName="err w4">
                <input type="hidden" name="hall_id" value={h.id} />
                <label className="field">Date<input id={`bd-${h.id}`} name="date" type="date" required min={todayIst()} /></label>
                <label className="field">From (optional)<input id={`bf-${h.id}`} name="from" type="time" step={1800} /></label>
                <label className="field">To (optional)<input id={`bt-${h.id}`} name="to" type="time" step={1800} /></label>
                <label className="field">Reason (private)<input id={`br-${h.id}`} name="reason" maxLength={120} placeholder="Private event" /></label>
                <p className="fine w4">Leave the times empty to block the whole day.</p>
                <div className="row w4"><PendingButton className="btn ghost">Block this time</PendingButton></div>
              </KeepForm>

              <h3 className="formhead">Hall details</h3>
              <KeepForm action={saveHall} className="grid" errorClassName="err w4">
                <HallFields h={h} prefix={`h-${h.id}`} />
                <div className="row w4"><PendingButton>Save hall</PendingButton></div>
              </KeepForm>
              <div className="row" style={{ marginTop: 12 }}>
                <form action={setHallActive}><input type="hidden" name="id" value={h.id} /><input type="hidden" name="active" value={h.active ? "false" : "true"} />
                  <PendingButton className="btn ghost">{h.active ? "Hide from artists" : "Show to artists"}</PendingButton></form>
                <form action={removeHall} className="row"><input type="hidden" name="id" value={h.id} />
                  <label className="row fine"><input type="checkbox" name="confirm" value="yes" required /> Remove {h.name}</label>
                  <PendingButton className="btn ghost" pendingText="Removing…">Remove hall</PendingButton></form>
              </div>
            </details>
          );
        })}
        {halls.length < HALL_MAX ? (
          <details className="panel" open={halls.length === 0}>
            <summary><b>+ Add a hall</b></summary>
            <KeepForm action={saveHall} className="grid" style={{ marginTop: 12 }} errorClassName="err w4">
              <HallFields prefix="new-hall" />
              <div className="row w4"><PendingButton>Add hall</PendingButton></div>
            </KeepForm>
          </details>
        ) : <p className="fine">You have the most halls a studio can list ({HALL_MAX}).</p>}
      </div>
    </>
  );
}
