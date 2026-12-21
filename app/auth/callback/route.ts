import { NextResponse, type NextRequest } from "next/server";
import { safeNextPath } from "@/lib/safe-next";
import { getSupabase } from "@/lib/supabase";
import { isStudioUser } from "@/lib/auth";

/** Where email links and Google/Apple sign-in come back to. */
export async function GET(request: NextRequest) {
  const url = new URL(request.url);
  const code = url.searchParams.get("code");
  const next = url.searchParams.get("next") ?? "/";
  const safeNext = safeNextPath(next, "/");
  const supabase = await getSupabase();
  if (supabase && code) {
    const { data, error } = await supabase.auth.exchangeCodeForSession(code);
    if (!error) {
      // Studios sign in with their password only. The one exception is the "Forgot password" link,
      // which signs them in just to set a new password.
      if (safeNext !== "/login/reset" && data.user && (await isStudioUser(data.user.id))) {
        await supabase.auth.signOut();
        return NextResponse.redirect(new URL("/login?as=studio&error=studioonly", url.origin));
      }
      return NextResponse.redirect(new URL(safeNext, url.origin));
    }
  }
  return NextResponse.redirect(new URL("/login?error=1", url.origin));
}
