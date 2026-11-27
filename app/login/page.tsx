import { redirect } from "next/navigation";
import { getSupabase, supabaseConfigured } from "@/lib/supabase";

export const metadata = { title: "Sign in · Dancers WKND" };

const site = () => process.env.NEXT_PUBLIC_SITE_URL ?? "http://localhost:3000";
const safeNext = (n: FormDataEntryValue | null) => {
  const s = String(n ?? "/me");
  return s.startsWith("/") && !s.startsWith("//") ? s : "/me";
};

async function withGoogle(formData: FormData) {
  "use server";
  const supabase = await getSupabase();
  if (!supabase) redirect("/login?error=1");
  const next = safeNext(formData.get("next"));
  const { data, error } = await supabase.auth.signInWithOAuth({
    provider: "google",
    options: { redirectTo: `${site()}/auth/callback?next=${encodeURIComponent(next)}` },
  });
  redirect(error || !data.url ? "/login?error=1" : data.url);
}

async function withEmail(formData: FormData) {
  "use server";
  const email = String(formData.get("email") ?? "").trim().toLowerCase();
  const next = safeNext(formData.get("next"));
  const supabase = await getSupabase();
  if (!supabase || !email) redirect("/login?error=1");
  const { error } = await supabase.auth.signInWithOtp({
    email,
    options: { emailRedirectTo: `${site()}/auth/callback?next=${encodeURIComponent(next)}` },
  });
  redirect(error ? "/login?error=1" : "/login?sent=1");
}

export default async function LoginPage({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const sp = await searchParams;
  const next = sp.next ?? "/me";
  return (
    <>
      <section className="stage"><div className="wrap hero small"><h1>Sign <span>in</span></h1></div></section>
      <main className="wrap">
        <div className="panel narrow">
          <h1>Welcome</h1>
          <p>Save your details, see your bookings and follow your favourite styles. Studios sign in here too.</p>
          {!supabaseConfigured && <p className="err">Sign-in isn&apos;t connected yet. See the README.</p>}
          {sp.sent && <p className="ok">Link sent. Check your inbox.</p>}
          {sp.error && <p className="err">Sign-in didn&apos;t work. Please try again.</p>}
          <form action={withGoogle}>
            <input type="hidden" name="next" value={next} />
            <button className="btn big google" type="submit">
              <svg width="18" height="18" viewBox="0 0 48 48" aria-hidden="true"><path fill="#FFC107" d="M43.6 20.5H42V20H24v8h11.3C33.7 32.7 29.2 36 24 36c-6.6 0-12-5.4-12-12s5.4-12 12-12c3 0 5.8 1.1 7.9 3l5.7-5.7C34 6.1 29.3 4 24 4 12.9 4 4 12.9 4 24s8.9 20 20 20 20-8.9 20-20c0-1.3-.1-2.4-.4-3.5z"/><path fill="#FF3D00" d="m6.3 14.7 6.6 4.8C14.7 15.1 19 12 24 12c3 0 5.8 1.1 7.9 3l5.7-5.7C34 6.1 29.3 4 24 4 16.3 4 9.7 8.3 6.3 14.7z"/><path fill="#4CAF50" d="M24 44c5.2 0 9.9-2 13.4-5.2l-6.2-5.2C29.2 35.1 26.7 36 24 36c-5.2 0-9.6-3.3-11.3-7.9l-6.5 5C9.5 39.6 16.2 44 24 44z"/><path fill="#1976D2" d="M43.6 20.5H42V20H24v8h11.3c-.8 2.2-2.2 4.2-4.1 5.6l6.2 5.2C37 39.2 44 34 44 24c0-1.3-.1-2.4-.4-3.5z"/></svg>
              Continue with Google
            </button>
          </form>
          <div className="or"><span>or</span></div>
          <form action={withEmail} style={{ display: "grid", gap: 12 }}>
            <input type="hidden" name="next" value={next} />
            <label className="field">Email<input id="email" name="email" type="email" required autoComplete="email" /></label>
            <button className="btn ghost big" type="submit">Email me a sign-in link</button>
          </form>
          <p className="fine">Booking a workshop doesn&apos;t need an account. You can always continue as a guest.</p>
        </div>
      </main>
    </>
  );
}
