import { NextResponse } from "next/server";
import { fail, ok, preflight, readJson, requireStudio } from "@/lib/api";
import { anonClient, passwordProblem, PW_MESSAGES, studioAuthPassword } from "@/lib/auth";

export const OPTIONS = preflight;

/** POST /api/v1/studio/password  { current_password, new_password } — studio changes its own password. */
export async function POST(req: Request) {
  const s = await requireStudio(req);
  if (s instanceof NextResponse) return s;
  const { current_password, new_password } = await readJson<{ current_password: string; new_password: string }>(req);
  const { data: st } = await s.db.from("studios").select("name").eq("id", s.studioId).maybeSingle();
  const problem = passwordProblem(String(new_password ?? ""), { studioName: st?.name, current: String(current_password ?? "") });
  if (problem) return fail(400, "weak_password", PW_MESSAGES[problem]);
  const { data: { user } } = await s.db.auth.getUser();
  if (!user?.email) return fail(401, "unauthorized", "Sign in as a studio first.");
  const check = await anonClient().auth.signInWithPassword({ email: user.email, password: studioAuthPassword(String(current_password ?? "")) });
  if (check.error) return fail(403, "wrong_password", "Your current password isn't right.");
  // Bearer-token callers have no cookie session, so update through the session we just proved.
  const session = check.data.session;
  if (!session) return fail(500, "update_failed", "Couldn't update the password.");
  const c = anonClient();
  await c.auth.setSession({ access_token: session.access_token, refresh_token: session.refresh_token });
  const { error } = await c.auth.updateUser({ password: studioAuthPassword(String(new_password)) });
  return error ? fail(500, "update_failed", "Couldn't update the password.") : ok({ saved: true });
}
