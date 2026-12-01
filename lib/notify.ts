import "server-only";
import { getAdminSupabase } from "./admin";
import { directions } from "./maps";
import { policyText } from "./policy";
import { istWhen, ticketQrUrl, ticketUrl } from "./tickets";

const esc = (s: string) => s.replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]!);

/**
 * Emails the studio about a confirmed booking (via Resend, if RESEND_API_KEY is set).
 * The booking also always appears on the studio dashboard, so a failed email loses nothing.
 */
export async function notifyStudioOfBooking(bookingId: string) {
  const apiKey = process.env.RESEND_API_KEY;
  const from = process.env.NOTIFY_FROM_EMAIL;
  const db = getAdminSupabase();
  if (!apiKey || !from || !db) return;
  const { data: b } = await db
    .from("bookings")
    .select("name, phone, email, age, amount_inr, status, ticket_code, workshop:workshops(title, choreographer_name, starts_at), studio:studios(name, notify_email)")
    .eq("id", bookingId)
    .single();
  const booking = b as unknown as {
    name: string; phone: string; email: string; age: number | null; amount_inr: number; status: string; ticket_code: string;
    workshop: { title: string; choreographer_name: string; starts_at: string };
    studio: { name: string; notify_email: string | null };
  } | null;
  if (!booking?.studio.notify_email) return;
  const when = new Date(booking.workshop.starts_at).toLocaleString("en-IN", { timeZone: "Asia/Kolkata", dateStyle: "medium", timeStyle: "short" });
  const subject = `New booking: ${booking.name} for ${booking.workshop.choreographer_name} (${when})`;
  const html = `<p style="margin:0 0 20px;font-family:'Helvetica Neue',Helvetica,Arial,sans-serif;font-size:26px;font-weight:700;letter-spacing:-1px;color:#0F0D0C">cue<span style="color:#C8160F">D</span></p>
<p><b>${esc(booking.name)}</b> booked <b>${esc(booking.workshop.title)}</b> with ${esc(booking.workshop.choreographer_name)} on ${esc(when)}.</p>
<p>${booking.age ? `Age: ${booking.age}<br>` : ""}Phone: ${esc(booking.phone)}<br>Email: ${esc(booking.email)}<br>${booking.status === "test"
    ? `Price: ₹${booking.amount_inr} (test booking, no money taken online)<br><b>Collect ₹${booking.amount_inr} from the dancer.</b><br>`
    : `Paid: ₹${booking.amount_inr}<br>`}Ticket: <b style="letter-spacing:1px">${esc(booking.ticket_code)}</b></p>
<p>All registrations are on your cueD studio dashboard. At the door, scan the dancer's QR with your phone camera and tap Check in.</p>`;
  await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: { "content-type": "application/json", authorization: `Bearer ${apiKey}` },
    body: JSON.stringify({ from, to: booking.studio.notify_email, subject, html }),
  }).catch(() => undefined);
}

/**
 * Emails the dancer their ticket: one block per workshop with the QR, code, time, place and the refund policy
 * they agreed to. Call only after the settle RPC reports it settled something, so retries never send twice.
 * Skips quietly when Resend isn't configured.
 */
export async function notifyDancerOfBooking(bookingId: string) {
  const apiKey = process.env.RESEND_API_KEY;
  const from = process.env.NOTIFY_FROM_EMAIL;
  const db = getAdminSupabase();
  if (!apiKey || !from || !db) return;
  const { data } = await db
    .from("bookings")
    .select("name, email, status, amount_inr, fee_inr, ticket_code, policy_text, workshop:workshops(title, choreographer_name, song, starts_at), studio:studios(name, address, area, lat, lng, refund_policy_preset, refund_policy)")
    .eq("id", bookingId)
    .single();
  const b = data as unknown as {
    name: string; email: string; status: string; amount_inr: number; fee_inr: number; ticket_code: string; policy_text: string | null;
    workshop: { title: string; choreographer_name: string; song: string | null; starts_at: string };
    studio: { name: string; address: string | null; area: string | null; lat: number | null; lng: number | null; refund_policy_preset: string | null; refund_policy: string | null };
  } | null;
  if (!b?.email) return;
  const first = b.name.split(" ")[0];
  const when = istWhen(b.workshop.starts_at);
  const place = b.studio.address ?? b.studio.area;
  const policy = b.policy_text ?? policyText(b.studio);
  const paid = b.status === "test" ? `Booked. Nothing was charged online; the studio will tell you how to pay ₹${b.amount_inr}.` :b.amount_inr > 0 ? `Paid ₹${b.amount_inr + (b.fee_inr ?? 0)}` : "Free workshop";
  const subject = `You're in: ${b.workshop.choreographer_name} at ${b.studio.name}, ${when}`;
  const html = `<div style="font-family:Arial,Helvetica,sans-serif;max-width:520px;margin:0 auto;color:#0F0D0C">
<p style="margin:0 0 20px;font-family:'Helvetica Neue',Helvetica,Arial,sans-serif;font-size:26px;font-weight:700;letter-spacing:-1px;color:#0F0D0C">cue<span style="color:#C8160F">D</span></p>
<h1 style="font-size:24px;margin:0 0 6px">You're in, ${esc(first)}!</h1>
<p style="margin:0 0 18px;color:#6B645C">See you on the floor. Show this QR at the door.</p>
<div style="border:1px solid #E3DCD1;border-radius:16px;padding:18px;text-align:center">
  <p style="margin:0;font-size:20px;font-weight:bold">${esc(b.workshop.choreographer_name)}</p>
  ${b.workshop.song ? `<p style="margin:4px 0 0">&#9834; ${esc(b.workshop.song)}</p>` : ""}
  <p style="margin:8px 0 0"><b>${esc(when)}</b><br>${esc(b.studio.name)}${place ? `<br><span style="color:#6B645C">${esc(place)}</span>` : ""}</p>
  <img src="${ticketQrUrl(b.ticket_code)}" width="220" height="220" alt="Ticket QR code ${esc(b.ticket_code)}" style="display:block;margin:16px auto 8px;border:0">
  <p style="margin:0;font-size:22px;letter-spacing:3px;font-weight:bold">${esc(b.ticket_code)}</p>
  <p style="margin:14px 0 0"><a href="${ticketUrl(b.ticket_code)}" style="background:#C8160F;color:#fff;padding:10px 18px;border-radius:999px;text-decoration:none;font-weight:bold">View ticket</a>
  &nbsp; <a href="${esc(directions(b.studio))}" style="color:#C8160F;font-weight:bold">Directions</a></p>
</div>
<p style="margin:16px 0 4px;font-size:13px"><b>${esc(b.studio.name)} refund policy</b></p>
<p style="margin:0;font-size:13px;color:#6B645C">${esc(policy)}</p>
<p style="margin:16px 0 0;font-size:13px;color:#6B645C">${esc(paid)} · ${esc(b.workshop.title)}</p>
</div>`;
  await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: { "content-type": "application/json", authorization: `Bearer ${apiKey}` },
    body: JSON.stringify({ from, to: b.email, subject, html }),
  }).catch(() => undefined);
}
