import Link from "next/link";
import { redirect } from "next/navigation";
import { after } from "next/server";
import { revalidatePath } from "next/cache";
import { requireArtistAction, requireArtistPage } from "@/lib/artist-auth";
import { listVenues, sendRequest, type VenueHall } from "@/lib/requests-server";
import { notifyStudioOfRequest } from "@/lib/notify";
import { FACILITIES } from "@/lib/facilities";
import { addDays, fmtDay, fmtShort, istDay, weekStart } from "@/lib/format";
import { fmtClock, todayIst, windowRange } from "@/lib/venues";
import { DURATIONS } from "@/lib/requests";
import { gradient } from "@/lib/styles";
import { PendingButton } from "@/components/PendingButton";

export const dynamic = "force-dynamic";
export const metadata = { title: "Venues · Artist · cueD" };

const MAX_WEEK = 3; // this week and up to 3 more (4 weeks ahead)
const MIN = 60_000;
const istMinutes = (iso: string) => Math.round(((Date.parse(iso) + 330 * MIN) % 86_400_000) / MIN);

type Params = { q?: string; week?: string; hall?: string; start?: string; end?: string; sent?: string; err?: string; song?: string };
const qs = (p: Params) => {
  const u = new URLSearchParams(Object.entries(p).filter(([, v]) => v != null && v !== "") as [string, string][]);
  const s = u.toString();
  return s ? `?${s}` : "";
};

/** Sends a workshop request for a free window (send_artist_request in the database checks it all again). */
async function sendRequestAction(formData: FormData) {
  "use server";
  const { db } = await requireArtistAction();
  const keep: Params = { q: String(formData.get("q") ?? ""), week: String(formData.get("week") ?? "") };
  const song = String(formData.get("song") ?? "");
  const r = await sendRequest(db, Object.fromEntries(formData));
  if ("error" in r) {
    redirect(`/artist/venues${qs({ ...keep, hall: String(formData.get("hall_id") ?? ""), start: String(formData.get("win_start") ?? ""), end: String(formData.get("win_end") ?? ""), err: r.error, song })}#req-${formData.get("hall_id")}`);
  }
  after(() => notifyStudioOfRequest(r.id));
  revalidatePath("/artist", "layout");
  redirect(`/artist/venues${qs({ ...keep, sent: String(formData.get("studio_name") ?? "the studio").slice(0, 80) })}`);
}

/** The "Request a workshop" sheet for one free window: start and length inside it, song, price, slots, note. */
function RequestForm({ hall, studioName, start, end, sp }: { hall: VenueHall; studioName: string; start: string; end: string; sp: Params }) {
  const s = istMinutes(start), e = istMinutes(end) || 1440;
  const day = istDay(start);
  const starts: number[] = [];
  for (let m = s; m + 60 <= e; m += 30) starts.push(m);
  const maxLen = Math.min(360, e - s);
  const lens = DURATIONS.filter((d) => d <= maxLen);
  const hhmm = (m: number) => `${String(Math.floor(m / 60)).padStart(2, "0")}:${String(m % 60).padStart(2, "0")}`;
  return (
    <form action={sendRequestAction} className="panel reqsheet grid" id={`req-${hall.id}`}>
      <h3 className="formhead w4">Request a workshop · {fmtDay(day)}, {windowRange({ start, end })} free</h3>
      <p className="fine w4">Ask {studioName} to run a workshop with you in {hall.name}. Nothing is booked until they accept.</p>
      {sp.err && sp.hall === hall.id && <p className="err w4" role="alert">{sp.err}</p>}
      <input type="hidden" name="hall_id" value={hall.id} />
      <input type="hidden" name="date" value={day} />
      <input type="hidden" name="studio_name" value={studioName} />
      <input type="hidden" name="win_start" value={start} /><input type="hidden" name="win_end" value={end} />
      <input type="hidden" name="q" value={sp.q ?? ""} /><input type="hidden" name="week" value={sp.week ?? ""} />
      <label className="field">Start<select name="time" defaultValue={hhmm(starts[0] ?? s)}>{starts.map((m) => <option key={m} value={hhmm(m)}>{fmtClock(m)}</option>)}</select></label>
      <label className="field">Length<select name="duration_minutes" defaultValue={String(Math.min(120, maxLen))}>{lens.map((d) => <option key={d} value={d}>{d % 60 ? `${Math.floor(d / 60)}h 30m` : `${d / 60}h`}</option>)}</select></label>
      <label className="field">Suggested price ₹<input name="suggested_price_inr" type="number" min={0} inputMode="numeric" placeholder="800" /></label>
      <label className="field">Max slots<input name="max_slots" type="number" min={1} max={500} inputMode="numeric" placeholder={hall.capacity_people ? String(hall.capacity_people) : "30"} /></label>
      <label className="field w4">Song<input name="song" maxLength={160} placeholder="The track you'll teach" defaultValue={sp.song ?? ""} /></label>
      <label className="field w4">Note to the studio<textarea name="note" maxLength={500} rows={3} placeholder="Anything they should know" /></label>
      <p className="fine w4">Your start and length must fit inside the free time.</p>
      <div className="row w4"><PendingButton pendingText="Sending…">Send request</PendingButton><Link className="btn ghost" href={`/artist/venues${qs({ q: sp.q, week: sp.week, song: sp.song })}#hall-${hall.id}`}>Cancel</Link></div>
    </form>
  );
}

/** Venues: studios' halls and when they're free, this week and up to 4 weeks ahead. Tap a free time to request it. */
export default async function VenuesPage({ searchParams }: { searchParams: Promise<Params> }) {
  const sp = await searchParams;
  const { artist, db } = await requireArtistPage("/artist/venues");
  const week = Math.max(0, Math.min(MAX_WEEK, Number(sp.week) || 0));
  const today = todayIst();
  const from = addDays(weekStart(today), week * 7);
  const venues = await listVenues(db, artist.id, { q: sp.q, fromDay: from, days: 7 });
  const facility = new Map<string, (typeof FACILITIES)[number]>(FACILITIES.map((f) => [f.key, f]));
  const label = week === 0 ? "This week" : week === 1 ? "Next week" : `Week of ${fmtShort(from)}`;
  return (
    <>
      <div className="sechead" style={{ marginTop: 20 }}><h2>Venues</h2><span>{venues.length} studio{venues.length === 1 ? "" : "s"}</span></div>
      <p className="fine">Free times in studios&apos; halls. Tap one to ask the studio to run a workshop with you then.</p>
      {sp.sent && <p className="ok" role="status">Sent to {sp.sent}. You&apos;ll get an email when they reply.</p>}
      {sp.song && !sp.sent && <p className="ok" role="status">Running &ldquo;{sp.song}&rdquo; again? Tap a free time and it&apos;s filled in for you.</p>}
      <form method="get" action="/artist/venues" className="row" role="search" style={{ margin: "12px 0" }}>
        <input type="hidden" name="week" value={week || ""} />
        {sp.song && <input type="hidden" name="song" value={sp.song} />}
        <label className="field" style={{ flex: "1 1 220px" }}>Search studios<input name="q" defaultValue={sp.q ?? ""} placeholder="Studio name or area" /></label>
        <button className="btn ghost" type="submit">Search</button>
        {sp.q && <Link className="btn ghost" href={`/artist/venues${qs({ week: week ? String(week) : "", song: sp.song })}`}>Clear</Link>}
      </form>
      <nav className="weeknav" aria-label="Week">
        {week > 0 ? <Link className="btn ghost sm" href={`/artist/venues${qs({ q: sp.q, week: week - 1 ? String(week - 1) : "", song: sp.song })}`} aria-label="Previous week">←</Link> : <span className="btn ghost sm" aria-hidden="true" style={{ opacity: 0.3 }}>←</span>}
        <b>{label}</b><span className="fine">{fmtShort(from)} – {fmtShort(addDays(from, 6))}</span>
        {week < MAX_WEEK ? <Link className="btn ghost sm" href={`/artist/venues${qs({ q: sp.q, week: String(week + 1), song: sp.song })}`} aria-label="Next week">→</Link> : <span className="btn ghost sm" aria-hidden="true" style={{ opacity: 0.3 }}>→</span>}
      </nav>
      {venues.length === 0 && <p className="fine">{sp.q ? "No studio with halls matches that search." : "No studio has listed halls yet."}</p>}
      <div className="hallist">
        {venues.map(({ studio, halls }) => (
          <section key={studio.id} className="panel venue" aria-labelledby={`v-${studio.id}`}>
            <div className="sechead" style={{ margin: 0 }}>
              <h3 id={`v-${studio.id}`}><Link href={`/studios/${studio.slug}`}>{studio.name}</Link></h3>
              {studio.area && <span>{studio.area}</span>}
            </div>
            {halls.map((h) => {
              const days = h.days.filter((d) => d.windows.length || h.requested.some((r) => istDay(r.starts_at) === d.day));
              return (
                <div key={h.id} className="venuehall" id={`hall-${h.id}`}>
                  <div className="row" style={{ alignItems: "flex-start", flexWrap: "nowrap" }}>
                    {h.photo_url
                      // eslint-disable-next-line @next/next/no-img-element
                      ? <img className="hallthumb" src={h.photo_url} alt="" width={56} height={56} loading="lazy" />
                      : <span className="hallthumb" style={{ background: gradient(h.name) }} aria-hidden="true" />}
                    <div className="hallname">
                      <b>{h.name}</b>
                      <small>{[h.capacity_people ? `${h.capacity_people} people` : null, h.size_sqft ? `${h.size_sqft.toLocaleString("en-IN")} sq ft` : null, h.floor].filter(Boolean).join(" · ")}</small>
                      {h.facilities.length > 0 && <small className="hallfacs">{h.facilities.map((k) => facility.get(k)).filter(Boolean).map((f) => <span key={f!.key} title={f!.label}><span aria-hidden="true">{f!.icon}</span><span className="sr-only">{f!.label}</span></span>)}</small>}
                      {h.notes && <small>{h.notes}</small>}
                    </div>
                  </div>
                  {days.length ? (
                    <ul className="freestrip" aria-label={`${h.name}: free times, ${label.toLowerCase()}`}>
                      {days.map((d) => (
                        <li key={d.day}>
                          <b>{fmtDay(d.day)}</b>
                          {h.requested.filter((r) => istDay(r.starts_at) === d.day).map((r) => (
                            <span key={r.starts_at} className="pill trend">Requested · {windowRange({ start: r.starts_at, end: new Date(Date.parse(r.starts_at) + r.duration_minutes * MIN).toISOString() })}</span>
                          ))}
                          {d.windows.map((w) => (
                            <Link key={w.start} className="freechip" aria-label={`Request ${fmtDay(d.day)}, ${windowRange(w)}`}
                              href={`/artist/venues${qs({ q: sp.q, week: week ? String(week) : "", hall: h.id, start: w.start, end: w.end, song: sp.song })}#req-${h.id}`}>
                              {windowRange(w)} free
                            </Link>
                          ))}
                        </li>
                      ))}
                    </ul>
                  ) : <p className="fine">No free time {label.toLowerCase()}.</p>}
                  {sp.hall === h.id && sp.start && sp.end && <RequestForm hall={h} studioName={studio.name} start={sp.start} end={sp.end} sp={sp} />}
                </div>
              );
            })}
          </section>
        ))}
      </div>
    </>
  );
}
