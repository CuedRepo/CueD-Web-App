// "Your workshop is on cueD" emails to artists (part C). The decision and the email are pure; lib/notify.ts supplies
// the database and Resend. Sent once per workshop: the workshop's artist_notified_at is claimed before sending (so two
// saves at once can't both send) and released again if the email couldn't go out.

export type InviteWorkshop = {
  id: string; song: string | null; title: string; starts_at: string; duration_minutes: number; price_inr: number | null;
  artist_notified_at: string | null; studio: string; hall: string | null;
  artist: { name: string; code: string; status: "listed" | "approved" | "suspended" } | null;
  /** artist_contacts.email, or an approved artist's login email. */
  email: string | null;
};

export type InviteDeps = {
  load(workshopId: string): Promise<InviteWorkshop | null>;
  /** Sets artist_notified_at if it's still empty; true when this call got it. */
  claim(workshopId: string): Promise<boolean>;
  release(workshopId: string): Promise<void>;
  send(mail: { to: string; subject: string; html: string }): Promise<boolean>;
  site: string;
  now?: number;
};

export type InviteResult = "sent" | "already_sent" | "no_email" | "past" | "no_artist" | "missing" | "send_failed" | "busy";

const esc = (s: string) => s.replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]!);
const when = (iso: string) => new Date(iso).toLocaleString("en-IN", { timeZone: "Asia/Kolkata", weekday: "short", day: "numeric", month: "short", hour: "numeric", minute: "2-digit" });
const price = (n: number | null) => (n == null ? "Price to be announced" : n === 0 ? "Free" : `₹${n.toLocaleString("en-IN")}`);

/** The email: listed artists get their cueD ID and a sign-up link that opens the claim step; approved ones a link to /artist. */
export function inviteEmail(w: InviteWorkshop, site: string): { subject: string; html: string } {
  const a = w.artist!;
  const listed = a.status === "listed";
  const subject = listed ? `${w.studio} listed your workshop on cueD` : `${w.studio} added your workshop on cueD`;
  const cta = listed
    ? { href: `${site}/artist/apply?code=${encodeURIComponent(a.code)}`, label: "Sign up to see your dashboard" }
    : { href: `${site}/artist`, label: "Open your artist dashboard" };
  const html = `<div style="font-family:Arial,Helvetica,sans-serif;max-width:520px;margin:0 auto;color:#0F0D0C">
<p style="margin:0 0 20px;font-family:'Helvetica Neue',Helvetica,Arial,sans-serif;font-size:26px;font-weight:700;letter-spacing:-1px;color:#0F0D0C">cue<span style="color:#C8160F">D</span></p>
<h1 style="font-size:22px;margin:0 0 6px">Hey ${esc(a.name.split(" ")[0])}, you're on cueD</h1>
<p style="margin:0 0 16px;color:#6B645C">${esc(w.studio)} just put your workshop up for dancers to book.</p>
<div style="border:1px solid #E3DCD1;border-radius:16px;padding:18px">
  <p style="margin:0;font-size:18px;font-weight:bold">${esc(w.song || w.title)}</p>
  <p style="margin:8px 0 0"><b>${esc(when(w.starts_at))}</b> · ${w.duration_minutes} min<br>${esc(w.studio)}${w.hall ? ` · ${esc(w.hall)}` : ""}<br>${esc(price(w.price_inr))}</p>
</div>
${listed ? `<p style="margin:20px 0 4px;font-size:13px;color:#6B645C">Your cueD artist ID</p>
<p style="margin:0;font-size:34px;font-weight:bold;letter-spacing:6px">${esc(a.code)}</p>
<p style="margin:6px 0 0;font-size:13px;color:#6B645C">Studios can find you by this ID.</p>` : ""}
<p style="margin:22px 0 0"><a href="${esc(cta.href)}" style="background:#C8160F;color:#fff;padding:12px 20px;border-radius:999px;text-decoration:none;font-weight:bold">${esc(cta.label)}</a></p>
<p style="margin:14px 0 0;font-size:13px;color:#6B645C">${listed
    ? "With an artist account you see how many seats are filled, who's coming, and you can request studio halls for your own workshops."
    : "Your dashboard shows seats filled and who's coming."}</p>
</div>`;
  return { subject, html };
}

/** Emails the workshop's artist once, if we have an email for them and the workshop is still ahead. Never throws. */
export async function inviteArtistForWorkshop(deps: InviteDeps, workshopId: string): Promise<InviteResult> {
  try {
    const w = await deps.load(workshopId);
    if (!w) return "missing";
    if (!w.artist || w.artist.status === "suspended") return "no_artist";
    if (w.artist_notified_at) return "already_sent";
    if (Date.parse(w.starts_at) <= (deps.now ?? Date.now())) return "past";
    if (!w.email) return "no_email";
    if (!(await deps.claim(workshopId))) return "busy";
    const { subject, html } = inviteEmail(w, deps.site);
    if (await deps.send({ to: w.email, subject, html })) return "sent";
    await deps.release(workshopId);
    return "send_failed";
  } catch {
    return "send_failed";
  }
}
