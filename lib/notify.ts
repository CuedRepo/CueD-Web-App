import "server-only";
import { getAdminSupabase } from "./admin";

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
    .select("name, phone, email, age, amount_inr, status, workshop:workshops(title, choreographer_name, starts_at), studio:studios(name, notify_email)")
    .eq("id", bookingId)
    .single();
  const booking = b as unknown as {
    name: string; phone: string; email: string; age: number | null; amount_inr: number; status: string;
    workshop: { title: string; choreographer_name: string; starts_at: string };
    studio: { name: string; notify_email: string | null };
  } | null;
  if (!booking?.studio.notify_email) return;
  const when = new Date(booking.workshop.starts_at).toLocaleString("en-IN", { timeZone: "Asia/Kolkata", dateStyle: "medium", timeStyle: "short" });
  const subject = `New booking 🎉 ${booking.name} for ${booking.workshop.choreographer_name} (${when})`;
  const html = `<p><b>${esc(booking.name)}</b> booked <b>${esc(booking.workshop.title)}</b> with ${esc(booking.workshop.choreographer_name)} on ${esc(when)}.</p>
<p>${booking.age ? `Age: ${booking.age}<br>` : ""}Phone: ${esc(booking.phone)}<br>Email: ${esc(booking.email)}<br>Paid: ₹${booking.amount_inr}${booking.status === "test" ? " (test mode, no money taken)" : ""}</p>
<p>Another one! Every booking is on your Dancers WKND studio dashboard.</p>`;
  await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: { "content-type": "application/json", authorization: `Bearer ${apiKey}` },
    body: JSON.stringify({ from, to: booking.studio.notify_email, subject, html }),
  }).catch(() => undefined);
}
