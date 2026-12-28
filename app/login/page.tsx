import Link from "next/link";
import { HeroStunt } from "@/components/BrandArt";
import { redirect } from "next/navigation";
import { headers } from "next/headers";
import { allowEmail } from "@/lib/email-limit";
import { adminEmails, appleSignIn, getSupabase, getViewer, supabaseConfigured } from "@/lib/supabase";
import { KeepForm } from "@/components/KeepForm";
import { PendingButton } from "@/components/PendingButton";
import { phoneSignInOn } from "@/lib/site-settings";
import { safeNextPath } from "@/lib/safe-next";
import { isSiteAdminEmail, isStudioEmail, isStudioUser, passwordProblem, STUDIO_ONLY_PASSWORD, studioAuthPassword, studioLoginEmail } from "@/lib/auth";

export const dynamic = "force-dynamic";
export const metadata = { title: "Sign in · cueD" };

type Tab = "dancer" | "artist" | "studio" | "admin";
/** Google, Apple and one-time codes are for people (dancers and artists); artists sign in exactly like dancers. */
const personTab = (v: FormDataEntryValue | null): Tab => (v === "artist" ? "artist" : "dancer");
const site = () => process.env.NEXT_PUBLIC_SITE_URL ?? "http://localhost:3000";
const safeNext = (n: FormDataEntryValue | string | null | undefined, fallback = "/me") => safeNextPath(n ?? fallback, fallback);
const back = (as: Tab, q: Record<string, string>) => `/login?${new URLSearchParams({ as, ...q })}`;
const normPhone = (p: string) => {
  const d = p.replace(/\D/g, "");
  return d.length === 10 ? `+91${d}` : d.length === 12 && d.startsWith("91") ? `+${d}` : "";
};

async function withProvider(formData: FormData) {
  "use server";
  const provider = appleSignIn && formData.get("provider") === "apple" ? "apple" : "google";
  const as = personTab(formData.get("as"));
  const supabase = await getSupabase();
  if (!supabase) redirect(back(as, { error: "config" }));
  const next = safeNext(formData.get("next"));
  const { data, error } = await supabase.auth.signInWithOAuth({
    provider,
    options: { redirectTo: `${site()}/auth/callback?next=${encodeURIComponent(next)}` },
  });
  redirect(error || !data.url ? back(as, { error: "provider" }) : data.url);
}

/** Sends a one-time code (email, or SMS when an admin has turned phone sign-in on). Email also carries a sign-in link. */
/** Sign-in problems come back as { error } and show in the form (KeepForm), keeping what was typed. */
async function sendCode(formData: FormData): Promise<{ error: string } | undefined> {
  "use server";
  const as = personTab(formData.get("as"));
  const kind = formData.get("kind") === "phone" && (await phoneSignInOn()) ? "phone" : "email";
  const raw = String(formData.get("to") ?? "").trim();
  const next = safeNext(formData.get("next"));
  const supabase = await getSupabase();
  if (!supabase) return { error: ERR.config };
  const name = String(formData.get("name") ?? "").trim().slice(0, 80);
  const data = name ? { full_name: name } : undefined;
  if (kind === "email") {
    const email = raw.toLowerCase();
    if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) return { error: ERR.email };
    if (await isStudioEmail(email)) redirect(back("studio", { error: "studioonly" }));
    if (!(await allowEmail("signin", await headers(), email))) return { error: ERR.toomany };
    const { error } = await supabase.auth.signInWithOtp({ email, options: { data, emailRedirectTo: `${site()}/auth/callback?next=${encodeURIComponent(next)}` } });
    if (error) return { error: ERR.send };
    redirect(back(as, { step: "code", kind, to: email, next }));
  }
  const phone = normPhone(raw);
  if (!phone) return { error: ERR.phone };
  if (!(await allowEmail("signin", await headers(), phone))) return { error: ERR.toomany };
  const { error } = await supabase.auth.signInWithOtp({ phone, options: { data } });
  if (error) return { error: ERR.sms };
  redirect(back(as, { step: "code", kind, to: phone, next }));
}

async function verifyCode(formData: FormData): Promise<{ error: string } | undefined> {
  "use server";
  const kind = formData.get("kind") === "phone" && (await phoneSignInOn()) ? "phone" : "email";
  const to = String(formData.get("to") ?? "");
  const token = String(formData.get("code") ?? "").replace(/\D/g, "");
  const next = safeNext(formData.get("next"));
  const supabase = await getSupabase();
  if (!supabase) return { error: ERR.config };
  const { error } = kind === "email"
    ? await supabase.auth.verifyOtp({ email: to, token, type: "email" })
    : await supabase.auth.verifyOtp({ phone: to, token, type: "sms" });
  if (error) return { error: ERR.code };
  const { data: { user } } = await supabase.auth.getUser();
  if (user && (await isStudioUser(user.id))) {
    await supabase.auth.signOut();
    redirect(back("studio", { error: "studioonly" }));
  }
  redirect(next);
}

async function studioSignIn(formData: FormData): Promise<{ error: string } | undefined> {
  "use server";
  const username = String(formData.get("username") ?? "");
  const password = String(formData.get("password") ?? "");
  const supabase = await getSupabase();
  if (!supabase) return { error: ERR.config };
  const login = await studioLoginEmail(username);
  // Same message for an unknown studio and a wrong password, so names can't be probed.
  if (!login || !password) return { error: ERR.studio };
  const { error } = await supabase.auth.signInWithPassword({ email: login.email, password: studioAuthPassword(password) });
  if (error) return { error: error.status === 429 ? ERR.locked : ERR.studio };
  // Signed in with an easy-to-guess password (e.g. the studio name it was set up with): ask for a new one.
  // Staff who scanned a ticket before signing in go back to that ticket to check the dancer in.
  const ticket = String(formData.get("next") ?? "");
  const after = /^\/t\/[A-Z0-9]{10}$/.test(ticket) ? ticket : "/dashboard";
  redirect(passwordProblem(password, { studioName: login.name }) ? "/studio?weak=1#account" : after);
}

async function studioForgot(formData: FormData) {
  "use server";
  const supabase = await getSupabase();
  if (!supabase) redirect(back("studio", { error: "config" }));
  const login = await studioLoginEmail(String(formData.get("username") ?? ""));
  if (login && (await allowEmail("reset", await headers(), login.email))) await supabase.auth.resetPasswordForEmail(login.email, { redirectTo: `${site()}/auth/callback?next=/login/reset` });
  redirect(back("studio", { reset: "1" }));
}

/** Site admins sign in with email and password only (no Google, Apple or codes). */
async function adminSignIn(formData: FormData): Promise<{ error: string } | undefined> {
  "use server";
  const email = String(formData.get("email") ?? "").trim().toLowerCase();
  const password = String(formData.get("password") ?? "");
  const supabase = await getSupabase();
  if (!supabase) return { error: ERR.config };
  if (!email || !password) return { error: ERR.admin };
  const { data, error } = await supabase.auth.signInWithPassword({ email, password });
  if (error || !data.user) return { error: error?.status === 429 ? ERR.locked : ERR.admin };
  const { data: p } = await supabase.from("profiles").select("role").eq("id", data.user.id).maybeSingle();
  // A valid password on a non-admin account gets the same message, and no session.
  if (p?.role !== "admin" && !adminEmails().includes(email)) {
    await supabase.auth.signOut();
    return { error: ERR.admin };
  }
  redirect("/admin");
}

/** Emails a set/reset-password link, but only to admin emails. Always shows the same message. */
async function adminForgot(formData: FormData) {
  "use server";
  const email = String(formData.get("email") ?? "").trim().toLowerCase();
  const supabase = await getSupabase();
  if (!supabase) redirect(back("admin", { error: "config" }));
  if (/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email) && (await isSiteAdminEmail(email)) && (await allowEmail("reset", await headers(), email))) {
    await supabase.auth.resetPasswordForEmail(email, { redirectTo: `${site()}/auth/callback?next=/login/reset` });
  }
  redirect(back("admin", { reset: "1" }));
}

const ERR: Record<string, string> = {
  toomany: "Too many codes asked for. Wait an hour and try again, or sign in with Google.",
  config: "Sign-in isn't connected yet. See the README.",
  provider: "That sign-in didn't work. Please try again.",
  email: "Enter a valid email.",
  phone: "Enter a 10-digit Indian mobile number.",
  send: "Couldn't send the code. Wait a minute and try again.",
  sms: "Couldn't send the text. Phone sign-in needs an SMS provider set up in Supabase.",
  code: "That code is wrong or has expired.",
  studio: "That studio name and password don't match.",
  admin: "That admin email and password don't match.",
  locked: "Too many attempts. Wait a few minutes and try again.",
  studioonly: STUDIO_ONLY_PASSWORD,
  "1": "Sign-in didn't work. Please try again.",
};

const GoogleIcon = () => (
  <svg width="18" height="18" viewBox="0 0 48 48" aria-hidden="true"><path fill="#FFC107" d="M43.6 20.5H42V20H24v8h11.3C33.7 32.7 29.2 36 24 36c-6.6 0-12-5.4-12-12s5.4-12 12-12c3 0 5.8 1.1 7.9 3l5.7-5.7C34 6.1 29.3 4 24 4 12.9 4 4 12.9 4 24s8.9 20 20 20 20-8.9 20-20c0-1.3-.1-2.4-.4-3.5z"/><path fill="#FF3D00" d="m6.3 14.7 6.6 4.8C14.7 15.1 19 12 24 12c3 0 5.8 1.1 7.9 3l5.7-5.7C34 6.1 29.3 4 24 4 16.3 4 9.7 8.3 6.3 14.7z"/><path fill="#4CAF50" d="M24 44c5.2 0 9.9-2 13.4-5.2l-6.2-5.2C29.2 35.1 26.7 36 24 36c-5.2 0-9.6-3.3-11.3-7.9l-6.5 5C9.5 39.6 16.2 44 24 44z"/><path fill="#1976D2" d="M43.6 20.5H42V20H24v8h11.3c-.8 2.2-2.2 4.2-4.1 5.6l6.2 5.2C37 39.2 44 34 44 24c0-1.3-.1-2.4-.4-3.5z"/></svg>
);
const AppleIcon = () => (
  <svg width="18" height="18" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M16.4 12.6c0-2.4 2-3.6 2.1-3.7-1.1-1.7-2.9-1.9-3.5-1.9-1.5-.2-2.9.9-3.7.9-.8 0-1.9-.9-3.2-.8-1.6 0-3.1 1-4 2.5-1.7 3-.4 7.4 1.2 9.8.8 1.2 1.8 2.5 3 2.4 1.2 0 1.7-.8 3.1-.8 1.5 0 1.9.8 3.2.8 1.3 0 2.2-1.2 3-2.4.9-1.4 1.3-2.7 1.3-2.8 0 0-2.5-1-2.5-4zM14 5.4c.7-.8 1.1-1.9 1-3-1 0-2.1.7-2.8 1.5-.6.7-1.2 1.8-1 2.9 1.1.1 2.1-.6 2.8-1.4z"/></svg>
);

export default async function LoginPage({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const sp = await searchParams;
  const as: Tab = sp.as === "studio" ? "studio" : sp.as === "admin" ? "admin" : sp.as === "artist" ? "artist" : "dancer";
  const { user, profile } = await getViewer();
  if (user && !sp.step) redirect(profile?.role === "studio" ? "/dashboard" : profile?.role === "admin" ? "/admin" : as === "artist" ? safeNext(sp.next, "/artist") : "/me");
  // Artists land on /artist, which sends anyone not approved yet to the application.
  const next = safeNext(sp.next, as === "admin" ? "/admin" : as === "artist" ? "/artist" : "/me");
  const phoneSignIn = await phoneSignInOn();
  const kind = phoneSignIn && sp.kind === "phone" ? "phone" : "email";
  const err = sp.error ? ERR[sp.error] ?? ERR["1"] : null;

  const otp = sp.step === "code" ? (
    <KeepForm action={verifyCode} className="sheet-form">
      <input type="hidden" name="as" value={as} /><input type="hidden" name="kind" value={kind} />
      <input type="hidden" name="to" value={sp.to ?? ""} /><input type="hidden" name="next" value={next} />
      <p>We sent a 6-digit code to <b>{sp.to}</b>.{kind === "email" ? " You can also tap the link in that email." : ""}</p>
      <label className="field">Code<input name="code" inputMode="numeric" autoComplete="one-time-code" maxLength={6} required autoFocus /></label>
      <PendingButton className="btn big" pendingText="Checking…">Verify and sign in</PendingButton>
      <p className="fine"><Link href={back(as, { kind })}>Use another {kind === "phone" ? "number" : "email"}</Link></p>
    </KeepForm>
  ) : (
    <>
      <form action={withProvider}><input type="hidden" name="as" value={as} /><input type="hidden" name="next" value={next} /><input type="hidden" name="provider" value="google" />
        <button className="btn big google" type="submit"><GoogleIcon /> Continue with Google</button></form>
      {appleSignIn && <form action={withProvider}><input type="hidden" name="as" value={as} /><input type="hidden" name="next" value={next} /><input type="hidden" name="provider" value="apple" />
        <button className="btn big google" type="submit"><AppleIcon /> Continue with Apple</button></form>}
      <div className="or"><span>{phoneSignIn ? "or use a one-time code" : "or get a one-time code by email"}</span></div>
      {phoneSignIn && (
        <div className="seg small" role="tablist">
          <Link role="tab" aria-selected={kind === "email"} href={back(as, { kind: "email" })}>Email</Link>
          <Link role="tab" aria-selected={kind === "phone"} href={back(as, { kind: "phone" })}>Phone</Link>
        </div>
      )}
      <KeepForm action={sendCode} className="sheet-form">
        <input type="hidden" name="as" value={as} /><input type="hidden" name="kind" value={kind} /><input type="hidden" name="next" value={next} />
        {(as === "dancer" || as === "artist") && <label className="field">Your name (new accounts)<input name="name" autoComplete="name" /></label>}
        {kind === "phone"
          ? <label className="field">Mobile number<input name="to" type="tel" inputMode="tel" autoComplete="tel" placeholder="10-digit mobile" required /></label>
          : <label className="field">Email<input name="to" type="email" autoComplete="email" required /></label>}
        <PendingButton className="btn big" pendingText="Sending…">Send code</PendingButton>
      </KeepForm>
    </>
  );

  return (
    <>
      <section className="stage"><HeroStunt pose="flare" sticker="star-stitched" /><div className="wrap hero small"><h1>Sign <span>in</span></h1></div></section>
      <main className="wrap">
        <div className="panel narrow">
          {as === "admin" ? <h1>Site admin</h1> : (
            <div className="seg" role="tablist" aria-label="Who is signing in">
              <Link role="tab" aria-selected={as === "dancer"} href="/login">Dancer</Link>
              <Link role="tab" aria-selected={as === "artist"} href="/login?as=artist">Artist</Link>
              <Link role="tab" aria-selected={as === "studio"} href="/login?as=studio">Studio</Link>
            </div>
          )}
          {!supabaseConfigured && <p className="err">{ERR.config}</p>}
          {err && <p className="err" role="alert">{err}</p>}

          {as === "dancer" && <><p>Optional. You can book without one.</p>{otp}<p className="fine" style={{ textAlign: "center" }}>Are you an artist? <Link href="/login?as=artist">Apply here</Link></p></>}

          {as === "artist" && <><p>For choreographers and teachers. Use the same account you book with: sign in, then apply, and we&apos;ll approve you.</p>{otp}</>}

          {as === "admin" && (
            <>
              <p>cueD team only.</p>
              {sp.reset && <p className="ok">If that email has access, a link is on its way.</p>}
              <KeepForm action={adminSignIn} className="sheet-form">
                <label className="field">Admin email<input name="email" type="email" autoComplete="username" required /></label>
                <label className="field">Password<input name="password" type="password" autoComplete="current-password" required /></label>
                <PendingButton className="btn big" pendingText="Signing in…">Sign in as admin</PendingButton>
              </KeepForm>
              <details>
                <summary className="fine" style={{ cursor: "pointer" }}>First time, or forgot password?</summary>
                <form action={adminForgot} className="sheet-form" style={{ marginTop: 10 }}>
                  <label className="field">Admin email<input name="email" type="email" required /></label>
                  <button className="btn ghost" type="submit">Email me a link</button>
                </form>
              </details>
            </>
          )}

          {as === "studio" && (
            <>
                            {sp.reset && <p className="ok">If that studio exists, a reset link is on its way.</p>}
              <KeepForm action={studioSignIn} className="sheet-form">
                <input type="hidden" name="next" value={sp.next ?? ""} />
                <label className="field">Username (studio name)<input name="username" autoComplete="username" required /></label>
                <label className="field">Password<input name="password" type="password" autoComplete="current-password" required /></label>
                <PendingButton className="btn big" pendingText="Signing in…">Sign in to studio</PendingButton>
              </KeepForm>
              <details>
                <summary className="fine" style={{ cursor: "pointer" }}>Forgot password?</summary>
                <form action={studioForgot} className="sheet-form" style={{ marginTop: 10 }}>
                  <label className="field">Studio name<input name="username" required /></label>
                  <button className="btn ghost" type="submit">Email me a reset link</button>
                </form>
              </details>
              <p className="fine">New studio? Ask the cueD team.</p>
            </>
          )}
          <p className="fine" style={{ textAlign: "center", borderTop: "1px solid var(--line)", paddingTop: 12 }}>
            {as === "admin" ? <Link href="/login">Back to sign-in</Link> : <Link href="/login?as=admin">Admin</Link>}
          </p>
        </div>
      </main>
    </>
  );
}
