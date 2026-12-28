import { ok, preflight, readJson } from "@/lib/api";
import { anonClient, studioLoginEmail } from "@/lib/auth";
import { allowEmail } from "@/lib/email-limit";

export const OPTIONS = preflight;

/** POST /api/v1/auth/password-reset  { username } — emails the studio a reset link. Always answers the same way. */
export async function POST(req: Request) {
  const { username } = await readJson<{ username: string }>(req);
  const login = username ? await studioLoginEmail(String(username)) : null;
  // Same answer either way, so the limit doesn't reveal whether the studio exists.
  if (login && (await allowEmail("reset", req.headers, login.email))) {
    const site = process.env.NEXT_PUBLIC_SITE_URL ?? "http://localhost:3000";
    await anonClient().auth.resetPasswordForEmail(login.email, { redirectTo: `${site}/auth/callback?next=/login/reset` });
  }
  return ok({ sent: true, message: "If that studio exists, a reset link is on its way to its email." });
}
