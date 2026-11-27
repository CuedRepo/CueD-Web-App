import { redirect } from "next/navigation";
import { getSupabase, getViewer } from "@/lib/supabase";
import { studioAuthPassword } from "@/lib/auth";

export const dynamic = "force-dynamic";
export const metadata = { title: "Set a new password · Dancers WKND" };

async function setPassword(formData: FormData) {
  "use server";
  const a = String(formData.get("password") ?? ""), b = String(formData.get("confirm") ?? "");
  if (a.length < 8) redirect("/login/reset?error=short");
  if (a !== b) redirect("/login/reset?error=match");
  const supabase = await getSupabase();
  const { profile } = await getViewer();
  if (!supabase || profile?.role !== "studio") redirect("/login?as=studio");
  const { error } = await supabase.auth.updateUser({ password: studioAuthPassword(a) });
  redirect(error ? "/login/reset?error=failed" : "/studio?password=1");
}

const ERR: Record<string, string> = { short: "Make it at least 8 characters.", match: "Those two passwords don't match.", failed: "Couldn't save the password. Open the reset link again." };

/** Reached from the studio's password-reset email (the link signs the studio in first). */
export default async function ResetPage({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const sp = await searchParams;
  const { user, profile } = await getViewer();
  if (!user || profile?.role !== "studio") redirect("/login?as=studio");
  return (
    <>
      <section className="stage"><div className="wrap hero small"><h1>New <span>password</span>, new era</h1></div></section>
      <main className="wrap">
        <form action={setPassword} className="panel narrow">
          <h1>Set a new studio password</h1>
          {sp.error && <p className="err" role="alert">{ERR[sp.error] ?? ERR.failed}</p>}
          <label className="field">New password<input name="password" type="password" autoComplete="new-password" minLength={8} required /></label>
          <label className="field">Confirm new password<input name="confirm" type="password" autoComplete="new-password" minLength={8} required /></label>
          <button className="btn big" type="submit">Save password</button>
        </form>
      </main>
    </>
  );
}
