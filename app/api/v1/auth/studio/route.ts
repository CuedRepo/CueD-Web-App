import { fail, ok, preflight, readJson } from "@/lib/api";
import { anonClient, sessionBody, studioAuthPassword, studioLoginEmail } from "@/lib/auth";

export const OPTIONS = preflight;

/**
 * POST /api/v1/auth/studio  { username, password } — studio sign-in. The username is the studio's name.
 * Returns tokens; use them on /api/v1/studio/*. Each studio only ever sees its own data.
 */
export async function POST(req: Request) {
  const { username, password } = await readJson<{ username: string; password: string }>(req);
  if (!process.env.SUPABASE_SERVICE_ROLE_KEY) return fail(503, "not_configured", "The database isn't connected yet.");
  const login = username && password ? await studioLoginEmail(String(username)) : null;
  if (!login) return fail(401, "invalid_login", "That studio name and password don't match.");
  const { data, error } = await anonClient().auth.signInWithPassword({ email: login.email, password: studioAuthPassword(String(password)) });
  if (error?.status === 429) return fail(429, "too_many_attempts", "Too many attempts. Wait a few minutes and try again.");
  if (error || !data.session) return fail(401, "invalid_login", "That studio name and password don't match.");
  return ok({ ...sessionBody(data.session), studio: { id: login.studioId, name: login.name } });
}
