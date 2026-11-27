import { redirect } from "next/navigation";
import { getSupabase, supabaseConfigured } from "@/lib/supabase";

export const metadata = { title: "Sign in · Dancers WKND" };

async function sendLink(formData: FormData) {
  "use server";
  const email = String(formData.get("email") ?? "").trim();
  const next = String(formData.get("next") ?? "/studio");
  const supabase = await getSupabase();
  if (!supabase || !email) redirect("/login?error=1");
  const site = process.env.NEXT_PUBLIC_SITE_URL ?? "http://localhost:3000";
  const { error } = await supabase.auth.signInWithOtp({
    email,
    options: { emailRedirectTo: `${site}/auth/callback?next=${encodeURIComponent(next)}` },
  });
  redirect(error ? "/login?error=1" : "/login?sent=1");
}

export default async function LoginPage({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const sp = await searchParams;
  return (
    <>
      <section className="stage"><div className="wrap hero small"><h1>For <span>studios</span></h1></div></section>
      <main className="wrap">
        <div className="panel narrow">
          <h1>Studio login</h1>
          <p>We email you a one-tap sign-in link. No password.</p>
          {!supabaseConfigured && <p className="err">Sign-in isn&apos;t connected yet. See the README.</p>}
          {sp.sent && <p className="ok">Link sent. Check your inbox.</p>}
          {sp.error && <p className="err">Couldn&apos;t send the link. Check the email and try again.</p>}
          <form action={sendLink} style={{ display: "grid", gap: 12 }}>
            <input type="hidden" name="next" value={sp.next ?? "/studio"} />
            <label className="field">Email<input id="email" name="email" type="email" required autoComplete="email" /></label>
            <button className="btn" type="submit">Send sign-in link</button>
          </form>
        </div>
      </main>
    </>
  );
}
