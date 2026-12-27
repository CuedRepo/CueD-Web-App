// "Almost full" emails: which workshops count as almost full, and the email. Pure functions, safe to test.
import { istWhen } from "./tickets";
import { unsubscribeUrl, type DigestWorkshop } from "./alerts";

/** A workshop with a seat count, as the almost-full check reads it. */
export type SeatWorkshop = DigestWorkshop & { capacity: number | null; seats_filled: number | null; collab_name?: string | null };

/**
 * Only seat counts that are live: workshops booked on cueD (no external_source) and Rtribe listings (its import
 * reads the studio's enrolled count) Good Move (passes sold per ticket) and Manifest (seats sold per class). Vins, Dance Inn and DNA imports bring no seat counts, so they never qualify.
 */
export const LIVE_SEAT_SOURCES = new Set(["rtribe", "goodmove", "manifest"]);
export const hasLiveSeats = (w: Pick<SeatWorkshop, "external_source" | "capacity">) =>
  Boolean(w.capacity && w.capacity > 0) && (!w.external_source || LIVE_SEAT_SOURCES.has(w.external_source));

/** Seats left, or null without a live count. */
export function seatsLeft(w: SeatWorkshop): number | null {
  if (!hasLiveSeats(w)) return null;
  return Math.max(0, (w.capacity as number) - (w.seats_filled ?? 0));
}

/**
 * Almost full: at least one seat left, at least half the seats taken, and at most 5 left (or a fifth of a big
 * room: 12 of 60). Not when it starts within 3 hours, since there's no time left to act on the email.
 */
export function isAlmostFull(w: SeatWorkshop, now: number): boolean {
  const left = seatsLeft(w);
  if (left === null || left < 1) return false;
  if (Date.parse(w.starts_at) < now + 3 * 3600_000) return false;
  const cap = w.capacity as number;
  return (w.seats_filled ?? 0) >= cap / 2 && left <= Math.max(5, Math.ceil(cap / 5));
}

const esc = (s: string) => s.replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]!);

export function seatSubject(ws: SeatWorkshop[]): string {
  const [w] = ws;
  if (ws.length === 1) return `Only ${seatsLeft(w)} spots left: ${w.choreographer_name} at ${w.studio.name}`;
  return `${ws.length} workshops are almost full`;
}

/** The email: each almost-full workshop with spots left, linking to its page on cueD. */
export function seatHtml(ws: SeatWorkshop[], site: string, token: string): string {
  const rows = ws.map((w) => {
    const left = seatsLeft(w) ?? 0;
    const price = w.price_inr ? `₹${w.price_inr.toLocaleString("en-IN")}` : w.price_inr === 0 ? "Free" : "";
    const where = [w.studio.name, w.studio.area].filter(Boolean).join(", ");
    const who = w.collab_name ? `${w.choreographer_name} × ${w.collab_name}` : w.choreographer_name;
    return `<a href="${site}/w/${encodeURIComponent(w.id)}" style="display:block;text-decoration:none;color:#0F0D0C;border:1px solid #E3DCD1;border-left:5px solid #C8160F;border-radius:14px;padding:14px 16px;margin:0 0 10px">
  <span style="display:block;font-size:13px;font-weight:700;color:#C8160F">Only ${left} spot${left === 1 ? "" : "s"} left</span>
  <span style="display:block;font-size:18px;font-weight:700">${esc(who)}</span>
  <span style="display:block">${w.song ? `&#9834; ${esc(w.song)}` : esc(w.title)}</span>
  <span style="display:block;font-size:13px;color:#6B645C">${esc(where)} · ${esc(istWhen(w.starts_at))}${price ? ` · <b style="color:#0F0D0C">${price}</b>` : ""}</span>
</a>`;
  }).join("\n");
  return `<div style="font-family:Arial,Helvetica,sans-serif;max-width:520px;margin:0 auto;color:#0F0D0C">
<p style="margin:0 0 20px;font-family:'Helvetica Neue',Helvetica,Arial,sans-serif;font-size:26px;font-weight:700;letter-spacing:-1px;color:#0F0D0C">cue<span style="color:#C8160F">D</span></p>
<h1 style="font-size:24px;margin:0 0 6px">${ws.length === 1 ? "Almost full" : "These are almost full"}</h1>
<p style="margin:0 0 18px;color:#6B645C">Spots are going fast. If you were planning to go, now's the time.</p>
${rows}
<p style="margin:26px 0 0;font-size:12px;line-height:1.6;color:#6B645C">You're getting this because you asked for workshop alerts on <a href="${site}" style="color:#C8160F">getcued.in</a>. We tell you about each workshop once.<br><a href="${unsubscribeUrl(site, token)}" style="color:#6B645C">Unsubscribe in one tap</a></p>
</div>`;
}
