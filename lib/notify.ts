import "server-only";
import { getAdminSupabase } from "./admin";
import { directions } from "./maps";
import { policyText } from "./policy";
import { istWhen, ticketQrUrl, ticketUrl } from "./tickets";
import { adminEmails } from "./supabase";
import { sendEmail, siteUrl } from "./email";
import { inviteArtistForWorkshop, type InviteDeps, type InviteResult } from "./artist-invite";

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

/* ---------- Artists (Phase 1, part C) ---------- */

const wordmark = `<p style="margin:0 0 20px;font-family:'Helvetica Neue',Helvetica,Arial,sans-serif;font-size:26px;font-weight:700;letter-spacing:-1px;color:#0F0D0C">cue<span style="color:#C8160F">D</span></p>`;
const button = (href: string, label: string) => `<p style="margin:20px 0 0"><a href="${esc(href)}" style="background:#C8160F;color:#fff;padding:12px 20px;border-radius:999px;text-decoration:none;font-weight:bold">${esc(label)}</a></p>`;
const wrap = (body: string) => `<div style="font-family:Arial,Helvetica,sans-serif;max-width:520px;margin:0 auto;color:#0F0D0C">${wordmark}${body}</div>`;

/** The real database and Resend behind inviteArtistForWorkshop (lib/artist-invite.ts). */
function inviteDeps(): InviteDeps | null {
  const db = getAdminSupabase();
  if (!db) return null;
  return {
    site: siteUrl(),
    async load(id) {
      const { data } = await db.from("workshops")
        .select("id, song, title, starts_at, duration_minutes, price_inr, artist_notified_at, choreographer_id, studio:studios(name), hall:studio_halls(name), artist:choreographers!choreographer_id(name, code, status, user_id)")
        .eq("id", id).maybeSingle();
      const w = data as unknown as {
        id: string; song: string | null; title: string; starts_at: string; duration_minutes: number; price_inr: number | null; artist_notified_at: string | null;
        choreographer_id: string | null; studio: { name: string } | null; hall: { name: string } | null;
        artist: { name: string; code: string; status: "listed" | "approved" | "suspended"; user_id: string | null } | null;
      } | null;
      if (!w) return null;
      let email: string | null = null;
      if (w.choreographer_id) {
        const { data: c } = await db.from("artist_contacts").select("email").eq("choreographer_id", w.choreographer_id).maybeSingle();
        email = (c?.email as string | null) ?? null;
        if (!email && w.artist?.status === "approved" && w.artist.user_id) {
          const { data: p } = await db.from("profiles").select("email").eq("id", w.artist.user_id).maybeSingle();
          email = (p?.email as string | null) ?? null;
        }
      }
      return { ...w, studio: w.studio?.name ?? "A studio", hall: w.hall?.name ?? null, artist: w.artist ? { name: w.artist.name, code: w.artist.code, status: w.artist.status } : null, email };
    },
    async claim(id) {
      const { data } = await db.from("workshops").update({ artist_notified_at: new Date().toISOString() }).eq("id", id).is("artist_notified_at", null).select("id");
      return Boolean(data?.length);
    },
    async release(id) {
      await db.from("workshops").update({ artist_notified_at: null }).eq("id", id);
    },
    send: (m) => sendEmail(m),
  };
}

/**
 * Tells the workshop's artist it's on cueD, once per workshop: listed artists get their cueD ID and a sign-up link,
 * approved ones a link to their dashboard. Call after a workshop is created, or after its artist is switched (with
 * artist_notified_at reset). Skips quietly without an email, Resend, or for a workshop in the past. Never throws.
 */
export async function notifyArtistOfWorkshop(workshopId: string): Promise<InviteResult> {
  const deps = inviteDeps();
  return deps ? inviteArtistForWorkshop(deps, workshopId) : "missing";
}

/** Emails the cueD team (ADMIN_EMAILS) about a new artist application. */
export async function notifyAdminsOfApplication(appId: string) {
  const db = getAdminSupabase();
  const to = adminEmails();
  if (!db || !to.length) return;
  const { data: a } = await db.from("artist_applications").select("name, instagram, phone, claim_choreographer_id").eq("id", appId).maybeSingle();
  if (!a) return;
  const subject = `New artist application: ${a.name} @${a.instagram}`;
  await sendEmail({
    to, subject,
    html: wrap(`<p><b>${esc(a.name)}</b> (@${esc(a.instagram)}, ${esc(a.phone)}) applied for an artist account${a.claim_choreographer_id ? ", saying they're already on cueD" : ""}.</p>${button(`${siteUrl()}/admin?tab=artists`, "Review in admin")}`),
  });
}

/** Emails the applicant the admin's decision: approved (link to /artist) or not this time (with the admin's note). */
export async function notifyArtistOfDecision(appId: string) {
  const db = getAdminSupabase();
  if (!db) return;
  const { data: a } = await db.from("artist_applications").select("name, status, admin_note, user_id").eq("id", appId).maybeSingle();
  if (!a || a.status === "pending") return;
  const { data: p } = await db.from("profiles").select("email").eq("id", a.user_id).maybeSingle();
  if (!p?.email) return;
  const first = String(a.name).split(" ")[0];
  if (a.status === "approved") {
    await sendEmail({
      to: p.email as string, subject: `You're on cueD, ${first}!`,
      html: wrap(`<h1 style="font-size:22px;margin:0 0 8px">You're on cueD, ${esc(first)}!</h1><p>Your artist account is approved. See your workshops, update your profile, and soon request studio halls for your own workshops.</p>${button(`${siteUrl()}/artist`, "Open your artist dashboard")}`),
    });
  } else {
    await sendEmail({
      to: p.email as string, subject: "About your cueD artist application",
      html: wrap(`<p>Hi ${esc(first)}, thanks for applying. We couldn't approve your artist account this time.</p>${a.admin_note ? `<p style="border-left:3px solid #C8160F;padding-left:12px">${esc(String(a.admin_note))}</p>` : ""}<p>You can update your details and apply again.</p>${button(`${siteUrl()}/artist/apply`, "Apply again")}`),
    });
  }
}

/* ---------- Workshop requests (Phase 1, part D) ---------- */

type RequestMailRow = {
  id: string; status: string; starts_at: string; duration_minutes: number; song: string | null; suggested_price_inr: number | null; max_slots: number | null;
  note: string | null; studio_reply: string | null; choreographer_id: string;
  artist: { name: string; code: string; instagram: string | null; user_id: string | null } | null;
  studio: { name: string; slug: string; notify_email: string | null } | null;
  hall: { name: string } | null;
};

async function loadRequestForMail(requestId: string): Promise<{ r: RequestMailRow; phone: string | null; artistEmail: string | null } | null> {
  const db = getAdminSupabase();
  if (!db) return null;
  const { data } = await db.from("artist_requests")
    .select("id, status, starts_at, duration_minutes, song, suggested_price_inr, max_slots, note, studio_reply, choreographer_id, artist:choreographers(name, code, instagram, user_id), studio:studios(name, slug, notify_email), hall:studio_halls(name)")
    .eq("id", requestId).maybeSingle();
  const r = data as unknown as RequestMailRow | null;
  if (!r) return null;
  const { data: c } = await db.from("artist_contacts").select("phone, email").eq("choreographer_id", r.choreographer_id).maybeSingle();
  let artistEmail = (c?.email as string | null) ?? null;
  if (!artistEmail && r.artist?.user_id) {
    const { data: p } = await db.from("profiles").select("email").eq("id", r.artist.user_id).maybeSingle();
    artistEmail = (p?.email as string | null) ?? null;
  }
  return { r, phone: (c?.phone as string | null) ?? null, artistEmail };
}

const hrs = (m: number) => `${+(m / 60).toFixed(1)} hours`.replace(/^1 hours$/, "1 hour");

/** Emails the studio about a new workshop request (to its booking email). The request is on the dashboard either way. */
export async function notifyStudioOfRequest(requestId: string) {
  const got = await loadRequestForMail(requestId);
  if (!got?.r.studio?.notify_email || !got.r.artist) return;
  const { r, phone } = got;
  const when = istWhen(r.starts_at);
  const artist = r.artist!;
  await sendEmail({
    to: r.studio!.notify_email!,
    subject: `New workshop request: ${artist.name} for ${r.hall?.name ?? "your hall"}, ${when}`,
    html: wrap(`<p><b>${esc(artist.name)}</b> (cueD ID ${esc(artist.code)}) would like to run a workshop at ${esc(r.studio!.name)}.</p>
<div style="border:1px solid #E3DCD1;border-radius:16px;padding:16px">
<p style="margin:0"><b>${esc(when)}</b> · ${esc(hrs(r.duration_minutes))} · ${esc(r.hall?.name ?? "")}</p>
${r.song ? `<p style="margin:6px 0 0">&#9834; ${esc(r.song)}</p>` : ""}
<p style="margin:6px 0 0">${r.suggested_price_inr != null ? `Suggested price ₹${r.suggested_price_inr}` : "No price suggested"}${r.max_slots ? ` · up to ${r.max_slots} dancers` : ""}</p>
${r.note ? `<p style="margin:10px 0 0;color:#6B645C">&ldquo;${esc(r.note)}&rdquo;</p>` : ""}
</div>
<p style="margin:14px 0 0">${phone ? `Phone: ${esc(phone)}<br>` : ""}${artist.instagram ? `Instagram: <a href="https://www.instagram.com/${esc(artist.instagram)}/">@${esc(artist.instagram)}</a>` : ""}</p>
<p style="margin:8px 0 0;font-size:13px;color:#6B645C">Accept to open the workshop form already filled in, or decline with a reason. Nothing is booked until you save the workshop.</p>
${button(`${siteUrl()}/dashboard/requests`, "Answer the request")}`),
  });
}

/** Emails the artist the studio's answer: accepted (with the studio's page) or declined (with the reason). */
export async function notifyArtistOfReply(requestId: string) {
  const got = await loadRequestForMail(requestId);
  if (!got?.artistEmail || !got.r.studio || !got.r.artist) return;
  const { r, artistEmail } = got;
  const when = istWhen(r.starts_at);
  const first = r.artist!.name.split(" ")[0];
  if (r.status === "accepted") {
    await sendEmail({
      to: artistEmail, subject: `${r.studio!.name} is running your workshop on ${when}`,
      html: wrap(`<h1 style="font-size:22px;margin:0 0 8px">It's on, ${esc(first)}!</h1><p>${esc(r.studio!.name)} accepted your request and listed the workshop on cueD for ${esc(when)}${r.hall ? ` in ${esc(r.hall.name)}` : ""}. Dancers can book it now.</p>${button(`${siteUrl()}/studios/${encodeURIComponent(r.studio!.slug)}`, "See it on cueD")}`),
    });
  } else if (r.status === "declined") {
    await sendEmail({
      to: artistEmail, subject: `${r.studio!.name} can't take your ${when} request`,
      html: wrap(`<p>Hi ${esc(first)}, ${esc(r.studio!.name)} can't run your workshop on ${esc(when)}.</p>${r.studio_reply ? `<p style="border-left:3px solid #C8160F;padding-left:12px">${esc(r.studio_reply)}</p>` : ""}<p>Other halls might be free.</p>${button(`${siteUrl()}/artist/venues`, "Find another time")}`),
    });
  }
}

/**
 * Emails the studio (its booking email) about a new join request for a regular class, with what to look for in its
 * bank. The request is under Dashboard → Regulars → Join requests either way.
 */
export async function notifyStudioOfJoin(enrollmentId: string) {
  const db = getAdminSupabase();
  if (!db) return;
  const { data } = await db.from("regular_enrollments")
    .select("name, phone, plan, amount_inr, ref_code, utr, starts_on, class:regular_classes(title), studio:studios(name, notify_email)")
    .eq("id", enrollmentId).maybeSingle();
  const e = data as unknown as {
    name: string; phone: string; plan: string; amount_inr: number; ref_code: string; utr: string | null; starts_on: string | null;
    class: { title: string } | null; studio: { name: string; notify_email: string | null } | null;
  } | null;
  if (!e?.studio?.notify_email) return;
  const cls = e.class?.title ?? "a regular class";
  const plan = ({ trial: "Trial class", monthly: "Monthly", dropin: "Drop-in", pack: "Class pack" } as Record<string, string>)[e.plan] ?? e.plan;
  const paid = e.amount_inr > 0;
  await sendEmail({
    to: e.studio.notify_email,
    subject: paid ? `New join request: check ₹${e.amount_inr.toLocaleString("en-IN")} from ${e.name} (${e.ref_code})` : `New trial request: ${e.name} for ${cls}`,
    html: wrap(`<p><b>${esc(e.name)}</b> (+91 ${esc(e.phone)}) wants to join <b>${esc(cls)}</b>: ${esc(plan)}.</p>
<div style="border:1px solid #E3DCD1;border-radius:16px;padding:16px">
${paid ? `<p style="margin:0">Amount: <b>₹${e.amount_inr.toLocaleString("en-IN")}</b></p>
<p style="margin:6px 0 0">Look for the note <b style="color:#C8160F;letter-spacing:1px">${esc(e.ref_code)}</b>${e.utr ? ` or UTR <b>${esc(e.utr)}</b>` : ""} in your bank or UPI app.</p>`
    : `<p style="margin:0">Free trial. Reference <b>${esc(e.ref_code)}</b>.</p>`}
${e.starts_on ? `<p style="margin:6px 0 0">First class: ${esc(e.starts_on)}</p>` : ""}
</div>
<p style="margin:14px 0 0;font-size:13px;color:#6B645C">${paid ? "Confirm once the money is in your account, or reject with a reason." : "Confirm the trial spot, or reject with a reason."} Then send the dancer the WhatsApp message we fill in for you.</p>
${button(`${siteUrl()}/dashboard/regulars/requests`, "Open join requests")}`),
  });
}
