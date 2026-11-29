import { NextResponse, type NextRequest } from "next/server";
import { getSupabase } from "@/lib/supabase";

/**
 * Signs out. POST only: a GET link here was prefetched by Next.js <Link> as soon as the
 * Sign out button scrolled into view, which signed people out in the background
 * (they noticed on their next save, e.g. "Save profile" on /me).
 */
export async function POST(request: NextRequest) {
  const supabase = await getSupabase();
  // "local": only this browser. supabase-js defaults to "global", which signed the account out on every
  // device. "Sign out of all devices" on /me and /studio is the one that should do that.
  await supabase?.auth.signOut({ scope: "local" });
  return NextResponse.redirect(new URL("/", request.url), 303);
}

/** Old links and prefetches land here: do nothing and send them home. */
export function GET(request: NextRequest) {
  return NextResponse.redirect(new URL("/", request.url));
}
