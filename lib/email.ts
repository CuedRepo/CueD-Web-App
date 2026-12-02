import "server-only";

export type Mail = { to: string | string[]; subject: string; html: string };

/**
 * Emails not sent because Resend isn't set up (sample mode, local runs, tests): kept here instead, newest last, so the
 * flow can be checked without sending anything. Holds the last 50.
 */
export const emailOutbox: (Mail & { at: string })[] = [];

/** Sends one email through Resend. Skips quietly (into emailOutbox) without RESEND_API_KEY / NOTIFY_FROM_EMAIL. */
export async function sendEmail(mail: Mail): Promise<boolean> {
  const apiKey = process.env.RESEND_API_KEY;
  const from = process.env.NOTIFY_FROM_EMAIL;
  if (!apiKey || !from) {
    emailOutbox.push({ ...mail, at: new Date().toISOString() });
    if (emailOutbox.length > 50) emailOutbox.shift();
    if (process.env.NODE_ENV !== "production") console.info(`[email not sent: Resend not set up] ${mail.subject} -> ${String(mail.to)}`);
    return false;
  }
  try {
    const res = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: { "content-type": "application/json", authorization: `Bearer ${apiKey}` },
      body: JSON.stringify({ from, to: mail.to, subject: mail.subject, html: mail.html }),
    });
    return res.ok;
  } catch {
    return false;
  }
}

export const siteUrl = () => (process.env.NEXT_PUBLIC_SITE_URL ?? "https://www.getcued.in").replace(/\/+$/, "");
