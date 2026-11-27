import { NextResponse, type NextRequest } from "next/server";
import { getSupabase } from "@/lib/supabase";

export async function GET(request: NextRequest) {
  const supabase = await getSupabase();
  await supabase?.auth.signOut();
  return NextResponse.redirect(new URL("/", request.url));
}
