import Image from "next/image";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { getAdminSupabase } from "@/lib/admin";
import { getSupabase, getViewer } from "@/lib/supabase";
import { directions } from "@/lib/maps";
import { gradient } from "@/lib/styles";
import { artistNames } from "@/lib/collab";
import { PendingButton } from "@/components/PendingButton";
import { CHECK_IN_OPENS_HOURS, SAMPLE_TICKET_CODE, checkInClosed, checkInMessage, checkInOpen, checkInOpensAt, isTicketCode, istTime, istWhen, normalizeCode, type CheckInResult } from "@/lib/tickets";

export const dynamic = "force-dynamic";
export const metadata = { title: "Ticket · cueD", robots: { index: false, follow: false } };

type Ticket = {
  id: string; name: string; status: string; ticket_code: string; checked_in_at: string | null; studio_id: string;
  workshop: { title: string; choreographer_name: string; collab_name?: string | null; song: string | null; starts_at: string; duration_minutes: number };
  studio: { name: string; address: string | null; area: string | null; lat: number | null; lng: number | null };
};

/** Public ticket lookup by code (unguessable). Uses the server key; only safe fields reach the page. */
async function getTicket(code: string): Promise<Ticket | null> {
  const db = getAdminSupabase();
  if (!db) return null;
  const run = (collab: string) => db
    .from("bookings")
    .select(`id, name, status, ticket_code, checked_in_at, studio_id, workshop:workshops(title, choreographer_name, ${collab}song, starts_at, duration_minutes), studio:studios(name, address, area, lat, lng)`)
    .eq("ticket_code", code)
    .maybeSingle();
  // The collab artist's name (migration 0040); before it's run, the ticket loads without it.
  let r = await run("collab_name, ");
  if (r.error?.code === "42703") r = await run("");
  return r.data as unknown as Ticket | null;
}

async function checkIn(formData: FormData) {
  "use server";
  const code = normalizeCode(formData.get("code"));
  const undo = formData.get("undo") === "1";
  const supabase = await getSupabase();
  if (!supabase || !isTicketCode(code)) redirect(`/t/${code}`);
  const { data } = await supabase.rpc("check_in_ticket", { p_code: code, p_undo: undo }).maybeSingle();
  const r = (data ?? { status: "not_found" }) as CheckInResult;
  revalidatePath("/dashboard", "layout");
  redirect(`/t/${code}?ci=${r.status}${undo ? "&undo=1" : ""}`);
}

export default async function TicketPage({ params, searchParams }: { params: Promise<{ code: string }>; searchParams: Promise<Record<string, string | undefined>> }) {
  const code = normalizeCode((await params).code);
  const sp = await searchParams;
  if (!isTicketCode(code)) notFound();
  const t = code === SAMPLE_TICKET_CODE ? null : await getTicket(code);
  if (!t && code !== SAMPLE_TICKET_CODE) notFound();

  const { profile } = await getViewer();
  const staff = !!t && (profile?.role === "admin" || (profile?.role === "studio" && profile.studio_id === t.studio_id));
  const confirmed = t ? t.status === "paid" || t.status === "test" : false;
  const ended = t ? Date.parse(t.workshop.starts_at) + t.workshop.duration_minutes * 60_000 < Date.now() : false;
  const first = t?.name.split(" ")[0] ?? "Sample";
  const msg = sp.ci ? checkInMessage({ status: sp.ci as CheckInResult["status"], name: t?.name ?? null, checked_in_at: t?.checked_in_at ?? null }, sp.undo === "1") : null;

  return (
    <>
      <section className="stage"><div className="wrap hero small"><h1>Your <span>ticket</span></h1></div></section>
      <main className="wrap">
        <article className="ticket">
          <div className="ticket-head" style={{ background: gradient(t?.workshop.choreographer_name ?? "Sample") }}>
            <p className="ticket-for">{first}&apos;s ticket</p>
            <h2>{t ? artistNames(t.workshop) : "Sample artist"}</h2>
            {(t ? t.workshop.song : "Sample song") && <p>♪ {t ? t.workshop.song : "Sample song"}</p>}
          </div>
          <div className="ticket-body">
            {!t && <p className="testnote">Sample ticket.</p>}
            {t && !confirmed && <p className="err" role="alert">Not confirmed yet.</p>}
            {t?.checked_in_at && <p className="ok" role="status">{first} checked in at {istTime(t.checked_in_at)}</p>}
            {msg && !(sp.ci === "ok" && t?.checked_in_at) && <p className={sp.ci === "ok" ? "ok" : "err"} role="status">{msg}</p>}
            <Image className="ticket-qr" src={`/t/${code}/qr.png`} alt={`QR code for ticket ${code}`} width={240} height={240} unoptimized priority />
            <p className="ticket-code" aria-label={`Ticket code ${code.split("").join(" ")}`}>{code}</p>
            <dl className="ticket-facts">
              <div><dt>When</dt><dd>{t ? istWhen(t.workshop.starts_at) : "Sample date and time"}{ended && " · ended"}</dd></div>
              <div><dt>Where</dt><dd>{t ? t.studio.name : "Sample studio"}{t && (t.studio.address || t.studio.area) ? <span className="sub">{t.studio.address ?? t.studio.area}</span> : null}</dd></div>
              {t && <div><dt>Workshop</dt><dd>{t.workshop.title}</dd></div>}
            </dl>
            {t && <a className="btn ghost" href={directions({ ...t.studio })} target="_blank" rel="noopener noreferrer">Directions ↗</a>}
            <p className="fine">Show this at the door.</p>

            {staff && confirmed && !t?.checked_in_at && !checkInOpen(t!.workshop.starts_at) && (
              <p className="fine">Check-in opens {istWhen(checkInOpensAt(t!.workshop.starts_at))}, {CHECK_IN_OPENS_HOURS} hours before the start.</p>
            )}
            {staff && confirmed && checkInClosed(t!.workshop) && (
              <p className="fine">This workshop is over, so check-in is closed.{t?.checked_in_at ? ` Checked in at ${istTime(t.checked_in_at)}.` : ""}</p>
            )}
            {staff && confirmed && !checkInClosed(t!.workshop) && (t?.checked_in_at || checkInOpen(t!.workshop.starts_at)) && (
              <form action={checkIn} className="ticket-staff">
                <input type="hidden" name="code" value={code} />
                {t?.checked_in_at
                  ? <><input type="hidden" name="undo" value="1" /><PendingButton className="btn ghost big">Undo check-in</PendingButton></>
                  : <PendingButton className="btn big" pendingText="Checking in…">Check in {first}</PendingButton>}
              </form>
            )}
            {t && !staff && profile?.role === "studio" && <p className="fine">This ticket is for another studio.</p>}
            {t && !profile && <p className="fine">Studio staff: <Link href={`/login?as=studio&next=${encodeURIComponent(`/t/${code}`)}`}>sign in</Link> to check in.</p>}
          </div>
        </article>
      </main>
    </>
  );
}
