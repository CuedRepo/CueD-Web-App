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
    <div style={{ paddingBottom: 60 }}>
      <h1 className="page">Sign in</h1>
      <p className="tag">Studios sign in to add workshops and update how full they are. We&apos;ll email you a sign-in link, so there&apos;s no password.</p>
      {!supabaseConfigured && <p className="notice">Sign-in isn&apos;t set up yet. Add the Supabase keys from the README to turn it on.</p>}
      {sp.sent && <p className="ok">Check your inbox for the sign-in link.</p>}
      {sp.error && <p className="err">We couldn&apos;t send the link. Check the email address and try again.</p>}
      <form action={sendLink} className="stack" style={{ marginTop: 16 }}>
        <input type="hidden" name="next" value={sp.next ?? "/studio"} />
        <label className="full">Email<input className="field" id="email" name="email" type="email" required autoComplete="email" /></label>
        <div className="full"><button className="btn" type="submit">Email me a sign-in link</button></div>
      </form>
    </div>
  );
}
