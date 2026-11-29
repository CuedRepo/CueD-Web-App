import { redirect } from "next/navigation";
import { getSupabase, getViewer } from "@/lib/supabase";
import { passwordProblem, PASSWORD_HINT, PW_MESSAGES, studioAuthPassword } from "@/lib/auth";

export const dynamic = "force-dynamic";
export const metadata = { title: "Set a new password · cueD" };

async function setPassword(formData: FormData) {
  "use server";
  const a = String(formData.get("password") ?? ""), b = String(formData.get("confirm") ?? "");
  if (a !== b) redirect("/login/reset?error=match");
  const supabase = await getSupabase();
  const { profile } = await getViewer();
  if (!supabase || (profile?.role !== "studio" && profile?.role !== "admin")) redirect("/login?as=studio");
  const isAdmin = profile.role === "admin";
  const { data: st } = isAdmin ? { data: null } : await supabase.from("studios").select("name").eq("id", profile.studio_id ?? "").maybeSingle();
  const problem = passwordProblem(a, { studioName: st?.name });
  if (problem) redirect(`/login/reset?error=${problem}`);
  // Studio passwords carry a fixed prefix (see lib/auth.ts); admin passwords are stored as typed.
  const { error } = await supabase.auth.updateUser({ password: isAdmin ? a : studioAuthPassword(a) });
  redirect(error ? "/login/reset?error=failed" : isAdmin ? "/admin" : "/studio?password=1");
}

const ERR: Record<string, string> = { ...PW_MESSAGES, match: "The two passwords don't match.", failed: "Couldn't save the password. Open the reset link again." };

/** Reached from a studio's or admin's password email (the link signs them in first). */
export default async function ResetPage({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const sp = await searchParams;
  const { user, profile } = await getViewer();
  if (!user || (profile?.role !== "studio" && profile?.role !== "admin")) redirect("/login?as=studio");
  const who = profile.role === "admin" ? "admin" : "studio";
  return (
    <>
      <section className="stage"><div className="wrap hero small"><h1>New <span>password</span></h1></div></section>
      <main className="wrap">
        <form action={setPassword} className="panel narrow">
          <h1>Set a new {who} password</h1>
          {sp.error && <p className="err" role="alert">{ERR[sp.error] ?? ERR.failed}</p>}
          <label className="field">New password<input name="password" type="password" autoComplete="new-password" minLength={8} required /></label>
          <p className="fine">{PASSWORD_HINT}</p>
          <label className="field">Confirm new password<input name="confirm" type="password" autoComplete="new-password" minLength={8} required /></label>
          <button className="btn big" type="submit">Save password</button>
        </form>
      </main>
    </>
  );
}
