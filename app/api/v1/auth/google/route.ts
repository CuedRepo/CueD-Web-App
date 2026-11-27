import { fail, ok, preflight, readJson } from "@/lib/api";
import { anonClient, markSignupSource, platformOf, sessionBody } from "@/lib/auth";

export const OPTIONS = preflight;

/**
 * POST /api/v1/auth/google  { id_token, nonce? } — for the Android/iOS apps.
 * Sign in with the native Google SDK, send its ID token here, get Dancers WKND tokens back.
 */
export async function POST(req: Request) {
  const { id_token, nonce } = await readJson<{ id_token: string; nonce: string }>(req);
  if (!process.env.NEXT_PUBLIC_SUPABASE_URL) return fail(503, "not_configured", "The database isn't connected yet.");
  if (!id_token) return fail(400, "invalid_request", "id_token is required.");
  const { data, error } = await anonClient().auth.signInWithIdToken({ provider: "google", token: id_token, nonce });
  if (error || !data.session) return fail(401, "invalid_token", "Google sign-in failed.");
  await markSignupSource(data.session.user.id, platformOf(req));
  return ok(sessionBody(data.session));
}
