import { fail, ok, preflight, readJson } from "@/lib/api";
import { anonClient, markSignupSource, platformOf, sessionBody } from "@/lib/auth";

export const OPTIONS = preflight;

/**
 * POST /api/v1/auth/apple  { id_token, nonce? } — Sign in with Apple from the iOS (or Android) app.
 * Required by the App Store whenever Google sign-in is offered in the iOS app.
 */
export async function POST(req: Request) {
  const { id_token, nonce } = await readJson<{ id_token: string; nonce: string }>(req);
  if (!process.env.NEXT_PUBLIC_SUPABASE_URL) return fail(503, "not_configured", "The database isn't connected yet.");
  if (!id_token) return fail(400, "invalid_request", "id_token is required.");
  const { data, error } = await anonClient().auth.signInWithIdToken({ provider: "apple", token: id_token, nonce });
  if (error || !data.session) return fail(401, "invalid_token", "Apple sign-in failed.");
  await markSignupSource(data.session.user.id, platformOf(req, "ios"));
  return ok(sessionBody(data.session));
}
