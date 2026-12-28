// Workshop alerts: email checks and the digest/welcome emails. Pure functions, safe to import anywhere and to test.
import { istWhen } from "./tickets";

/** A workshop as the digest lists it. */
export type DigestWorkshop = {
  id: string;
  title: string;
  choreographer_name: string;
  song: string | null;
  starts_at: string;
  price_inr: number | null;
  external_source: string | null;
  studio: { slug: string; name: string; area: string | null };
};

/** A subscriber as the digest plans it. */
export type DigestSubscriber = { email: string; token: string; created_at?: string | null; last_sent_at?: string | null };

/**
 * Who gets today's digest and with which workshops. Each subscriber gets the workshops added since they were last
 * emailed (never before `floor`, 3 days back); someone never emailed gets those since the last run (`since`). People
 * with nothing new are skipped. Those waiting longest go first, and at most `budget` people get one, so anyone left
 * out today is first tomorrow, with what they missed. At most 30 workshops an email, soonest first.
 */
export function planDigest<W extends { id: string; starts_at: string; created_at: string }>(
  subs: DigestSubscriber[], workshops: W[], since: number, floor: number, budget: number,
): { sub: DigestSubscriber; workshops: W[] }[] {
  if (budget < 1) return [];
  const sorted = [...workshops].sort((a, b) => Date.parse(a.starts_at) - Date.parse(b.starts_at));
  const from = (s: DigestSubscriber) => (s.last_sent_at ? Math.max(Date.parse(s.last_sent_at), floor) : Math.max(since, floor));
  return subs
    .map((sub) => ({ sub, at: from(sub), workshops: sorted.filter((w) => Date.parse(w.created_at) > from(sub)).slice(0, 30) }))
    .filter((p) => p.workshops.length > 0)
    .sort((a, b) => a.at - b.at)
    .slice(0, budget)
    .map(({ sub, workshops: ws }) => ({ sub, workshops: ws }));
}

/** Lower-cased, trimmed email, or null when it doesn't look like one. Deliberately loose: Resend is the real check. */
export function normalizeEmail(raw: unknown): string | null {
  if (typeof raw !== "string") return null;
  const e = raw.trim().toLowerCase();
  if (e.length < 6 || e.length > 254) return null;
  return /^[^\s@<>()",;:]+@[^\s@<>()",;:]+\.[a-z]{2,}$/.test(e) ? e : null;
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
/** Whether a string can be an unsubscribe token (a UUID). Anything else is refused before touching the database. */
export const isToken = (t: unknown): t is string => typeof t === "string" && UUID.test(t);

/** Where a sign-up came from, kept short and plain: "home", "studio:<slug>" or "artist:<slug>". */
export function cleanSource(raw: unknown): string {
  const s = typeof raw === "string" ? raw.trim().toLowerCase() : "";
  return /^(home|studio:[a-z0-9-]{1,60}|artist:[\p{L}\p{N}-]{1,80})$/u.test(s) ? s : "home";
}

/** Splits a list into runs of at most n (Resend's batch API takes 100 emails a call). */
export function chunk<T>(list: T[], n: number): T[][] {
  const out: T[][] = [];
  for (let i = 0; i < list.length; i += n) out.push(list.slice(i, i + n));
  return out;
}

/** Hides most of an email for the unsubscribe page: "ad***@gmail.com". */
export function maskEmail(email: string): string {
  const [user, domain] = email.split("@");
  return `${user.slice(0, 2)}${"*".repeat(Math.max(1, Math.min(5, user.length - 2)))}@${domain}`;
}

export const unsubscribeUrl = (site: string, token: string) => `${site}/unsubscribe?t=${token}`;
export const confirmUrl = (site: string, token: string) => `${site}/alerts/confirm?t=${token}`;
export const oneClickUrl = (site: string, token: string) => `${site}/api/alerts/unsubscribe?t=${token}`;

const esc = (s: string) => s.replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]!);

export function digestSubject(n: number, first?: DigestWorkshop): string {
  if (n === 1 && first) return `New drop: ${first.choreographer_name} at ${first.studio.name}`;
  return `${n} new workshops just dropped on cueD`;
}

const LOGO = `<p style="margin:0 0 20px;font-family:'Helvetica Neue',Helvetica,Arial,sans-serif;font-size:26px;font-weight:700;letter-spacing:-1px;color:#0F0D0C">cue<span style="color:#C8160F">D</span></p>`;

function footer(site: string, token: string, whatsapp?: string | null) {
  return `<p style="margin:26px 0 0;font-size:12px;line-height:1.6;color:#6B645C">You're getting this because you asked for workshop alerts on <a href="${site}" style="color:#C8160F">getcued.in</a>. One email a day at most, and only when something new drops.${
    whatsapp ? ` Prefer WhatsApp? <a href="${esc(whatsapp)}" style="color:#C8160F">Follow our channel</a>.` : ""
  }<br><a href="${unsubscribeUrl(site, token)}" style="color:#6B645C">Unsubscribe in one tap</a></p>`;
}

/** The daily digest for one subscriber: every new workshop, soonest first, each linking to its studio's page. */
export function digestHtml(workshops: DigestWorkshop[], site: string, token: string, whatsapp?: string | null): string {
  const rows = workshops.map((w) => {
    const href = `${site}/studios/${encodeURIComponent(w.studio.slug)}`;
    const price = w.price_inr ? `₹${w.price_inr.toLocaleString("en-IN")}` : w.price_inr === 0 ? "Free" : "";
    const where = [w.studio.name, w.studio.area].filter(Boolean).join(", ");
    return `<a href="${href}" style="display:block;text-decoration:none;color:#0F0D0C;border:1px solid #E3DCD1;border-left:5px solid #C8160F;border-radius:14px;padding:14px 16px;margin:0 0 10px">
  <span style="display:block;font-size:18px;font-weight:700">${esc(w.choreographer_name)}</span>
  ${w.song ? `<span style="display:block;margin-top:2px">&#9834; ${esc(w.song)}</span>` : ""}
  <span style="display:block;margin-top:6px;font-size:13px;color:#6B645C">${esc(where)} · ${esc(istWhen(w.starts_at))}${price ? ` · <b style="color:#0F0D0C">${price}</b>` : ""}</span>
</a>`;
  }).join("\n");
  const n = workshops.length;
  return `<div style="font-family:Arial,Helvetica,sans-serif;max-width:520px;margin:0 auto;color:#0F0D0C">
${LOGO}
<h1 style="font-size:24px;margin:0 0 6px">${n === 1 ? "A new workshop just dropped" : `${n} new workshops just dropped`}</h1>
<p style="margin:0 0 18px;color:#6B645C">Your cue to move. Spots go fast, so grab yours early.</p>
${rows}
<p style="margin:18px 0 0"><a href="${site}" style="display:inline-block;background:#C8160F;color:#fff;text-decoration:none;font-weight:700;border-radius:999px;padding:12px 20px">See every workshop</a></p>
${footer(site, token, whatsapp)}
</div>`;
}

/** Sent once on sign-up, so the person knows it worked (and anyone signed up by someone else can leave in one tap). */
export function welcomeHtml(site: string, token: string, whatsapp?: string | null): string {
  return `<div style="font-family:Arial,Helvetica,sans-serif;max-width:520px;margin:0 auto;color:#0F0D0C">
${LOGO}
<h1 style="font-size:24px;margin:0 0 6px">Confirm your workshop alerts</h1>
<p style="margin:0 0 14px">Tap below and you'll hear first when new workshops land on cueD, from studios across Bengaluru. One email a day at most, and only when there's something new.</p>
<p style="margin:0 0 14px"><a href="${confirmUrl(site, token)}" style="display:inline-block;background:#C8160F;color:#fff;text-decoration:none;font-weight:700;border-radius:999px;padding:12px 20px">Confirm my email</a></p>
<p style="margin:0;font-size:13px;color:#6B645C">Didn't sign up? Ignore this email and you won't hear from us again.</p>
${footer(site, token, whatsapp)}
</div>`;
}

/** A workshop as a follow email lists it: the digest's fields plus the collab artist. */
export type FollowWorkshop = DigestWorkshop & { collab_name?: string | null; created_at: string };

export function followSubject(artist: string, workshops: FollowWorkshop[]): string {
  return workshops.length === 1 ? `${artist} has a new workshop at ${workshops[0].studio.name}` : `${artist} has ${workshops.length} new workshops on cueD`;
}

/**
 * The email to someone following an artist (or several): each followed artist with their new workshops, linking to
 * the artist's page. `groups` is [artist name, artist page URL, workshops][].
 */
export function followHtml(groups: [string, string, FollowWorkshop[]][], site: string, token: string): string {
  const blocks = groups.map(([artist, page, ws]) => {
    const rows = ws.map((w) => {
      const price = w.price_inr ? `₹${w.price_inr.toLocaleString("en-IN")}` : w.price_inr === 0 ? "Free" : "";
      const where = [w.studio.name, w.studio.area].filter(Boolean).join(", ");
      return `<span style="display:block;margin-top:8px">${w.song ? `&#9834; ${esc(w.song)}` : esc(w.title)}<br><span style="font-size:13px;color:#6B645C">${esc(where)} · ${esc(istWhen(w.starts_at))}${price ? ` · <b style="color:#0F0D0C">${price}</b>` : ""}</span></span>`;
    }).join("");
    return `<a href="${page}" style="display:block;text-decoration:none;color:#0F0D0C;border:1px solid #E3DCD1;border-left:5px solid #C8160F;border-radius:14px;padding:14px 16px;margin:0 0 10px">
  <span style="display:block;font-size:18px;font-weight:700">${esc(artist)}</span>${rows}
</a>`;
  }).join("\n");
  return `<div style="font-family:Arial,Helvetica,sans-serif;max-width:520px;margin:0 auto;color:#0F0D0C">
${LOGO}
<h1 style="font-size:24px;margin:0 0 6px">${groups.length === 1 ? `New from ${esc(groups[0][0])}` : "New from artists you follow"}</h1>
<p style="margin:0 0 18px;color:#6B645C">You asked to hear first. Spots go fast, so grab yours early.</p>
${blocks}
<p style="margin:26px 0 0;font-size:12px;line-height:1.6;color:#6B645C">You're getting this because you follow ${groups.length === 1 ? esc(groups[0][0]) : "these artists"} on <a href="${site}" style="color:#C8160F">getcued.in</a>. One email a day at most.<br><a href="${unsubscribeUrl(site, token)}" style="color:#6B645C">Unsubscribe in one tap</a></p>
</div>`;
}

/** Sent once when someone follows an artist, so they know it worked (and anyone added by someone else can leave). */
export function followWelcomeHtml(artist: string, page: string, site: string, token: string): string {
  return `<div style="font-family:Arial,Helvetica,sans-serif;max-width:520px;margin:0 auto;color:#0F0D0C">
${LOGO}
<h1 style="font-size:24px;margin:0 0 6px">Confirm to follow ${esc(artist)}</h1>
<p style="margin:0 0 14px">Tap below and you'll get an email when ${esc(artist)} has a new workshop on cueD, at any studio in Bengaluru. One a day at most.</p>
<p style="margin:0 0 14px"><a href="${confirmUrl(site, token)}" style="display:inline-block;background:#C8160F;color:#fff;text-decoration:none;font-weight:700;border-radius:999px;padding:12px 20px">Confirm my email</a></p>
<p style="margin:0;font-size:13px;color:#6B645C">Didn't ask for this? Ignore this email and you won't hear from us again. <a href="${page}" style="color:#6B645C">${esc(artist)}'s page</a></p>
<p style="margin:26px 0 0;font-size:12px;line-height:1.6;color:#6B645C"><a href="${unsubscribeUrl(site, token)}" style="color:#6B645C">Unsubscribe in one tap</a></p>
</div>`;
}
