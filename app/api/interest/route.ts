import { NextResponse } from "next/server";
import { getSupabase } from "@/lib/supabase";

// Toggles "Interested" for one device. Returns { interested: boolean }.
export async function POST(request: Request) {
  const { id, client } = (await request.json().catch(() => ({}))) as { id?: string; client?: string };
  if (!id || !client || client.length < 8 || client.length > 64) {
    return NextResponse.json({ error: "Missing workshop or device id" }, { status: 400 });
  }
  const supabase = await getSupabase();
  if (!supabase) return NextResponse.json({ error: "Not connected to a database" }, { status: 503 });
  const { data, error } = await supabase.rpc("toggle_interest", { p_workshop: id, p_client: client });
  if (error) return NextResponse.json({ error: error.message }, { status: 400 });
  return NextResponse.json({ interested: data as boolean });
}
