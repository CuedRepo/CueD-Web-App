"use server";

import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { getSupabase, getViewer } from "@/lib/supabase";
import { getAdminSupabase } from "@/lib/admin";
import { parseInstagramHandle } from "@/lib/instagram";
import { cleanPhone, cleanWhatsapp, safeUrl } from "@/lib/studio-profile";
import { after } from "next/server";
import { approveApplication, rejectApplication } from "@/lib/artist-accounts";
import { notifyArtistOfDecision } from "@/lib/notify";

/** Site-admin actions for the shared artist directory (/admin → Artists). Every one checks the admin role first. */
const back = (q: string) => `/admin?tab=artists&${q}`;

async function adminDb() {
  const { profile } = await getViewer();
  if (profile?.role !== "admin") redirect("/login?as=admin");
  const db = getAdminSupabase();
  if (!db) redirect(back("artist=config"));
  return db;
}

function refresh() {
  revalidatePath("/admin");
  revalidatePath("/");
}

/** Edit an artist's public details and private contacts. Workshops linked to them show the new name and handle. */
/** Problems come back as { error } and show in the form (KeepForm), keeping what was typed. */
export async function saveArtist(formData: FormData): Promise<{ error: string } | undefined> {
  const db = await adminDb();
  const s = (k: string) => String(formData.get(k) ?? "").trim();
  const id = s("id");
  const name = s("name").replace(/\s+/g, " ").slice(0, 80);
  if (!id || !name) return { error: "Give the artist a name." };
  const ig = parseInstagramHandle(s("instagram"));
  if (ig === false) return { error: "That doesn't look like an Instagram handle." };
  const email = s("email").toLowerCase();
  if (email && !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) return { error: "That email doesn't look right." };
  const { error } = await db.from("choreographers").update({ name, instagram: ig, photo_url: safeUrl(s("photo_url")) }).eq("id", id);
  if (error) return { error: error.code === "23505" ? "Another artist already has that Instagram handle. Merge the two instead." : "Couldn't save that. Try again." };
  const { error: cErr } = await db.from("artist_contacts").upsert({
    choreographer_id: id, phone: cleanPhone(s("phone")), whatsapp: cleanWhatsapp(s("whatsapp")), email: email || null, updated_at: new Date().toISOString(),
  }, { onConflict: "choreographer_id" });
  await db.from("workshops").update({ choreographer_name: name, artist_instagram: ig }).eq("choreographer_id", id);
  refresh();
  if (cErr) return { error: "Saved the name and handle, but not the contact details. Check the phone and WhatsApp numbers." };
  redirect(back("artist=saved"));
}

/** Suspend (hidden from pickers and search; workshops keep the name) or bring back. */
export async function setArtistSuspended(formData: FormData) {
  const db = await adminDb();
  const id = String(formData.get("id") ?? "");
  const suspend = formData.get("op") === "suspend";
  const { data: a } = await db.from("choreographers").select("user_id").eq("id", id).maybeSingle();
  if (!a) redirect(back("artist=missing"));
  const status = suspend ? "suspended" : a.user_id ? "approved" : "listed";
  const { error } = await db.from("choreographers").update({ status }).eq("id", id);
  refresh();
  redirect(back(error ? "artist=failed" : suspend ? "artist=suspended" : "artist=restored"));
}

/** Merge a duplicate into the record to keep, by cueD IDs. The database function does the work in one go. */
export async function mergeArtists(formData: FormData): Promise<{ error: string } | undefined> {
  const db = await adminDb();
  const keep = String(formData.get("keep") ?? "").trim().toUpperCase();
  const drop = String(formData.get("drop") ?? "").trim().toUpperCase();
  if (formData.get("confirm") !== "yes") return { error: "Tick the box to confirm they're the same person." };
  if (!keep || !drop || keep === drop) return { error: "Enter two different cueD IDs." };
  const { data } = await db.from("choreographers").select("id, code").in("code", [keep, drop]);
  const k = data?.find((r) => r.code === keep), d = data?.find((r) => r.code === drop);
  if (!k || !d) return { error: "One of those cueD IDs isn't on cueD." };
  // As the signed-in admin when possible (is_admin() passes); the service role is allowed too.
  const userDb = await getSupabase();
  let { error } = await (userDb ?? db).rpc("merge_artists", { p_keep: k.id, p_drop: d.id });
  if (error && userDb) ({ error } = await db.rpc("merge_artists", { p_keep: k.id, p_drop: d.id }));
  refresh();
  if (error) return { error: `Couldn't merge. ${error.message.slice(0, 140)}` };
  redirect(back(`artist=merged&code=${keep}`));
}

/**
 * Approves an artist application. With `link_to` (or the artist's own claim) it links that listed artist; otherwise it
 * creates a new artist, unless someone on cueD has the same handle or phone (then it says so, to link instead).
 */
export async function approveArtist(formData: FormData) {
  await adminDb();
  const appId = String(formData.get("app_id") ?? "");
  const linkTo = String(formData.get("link_to") ?? "") || null;
  const r = await approveApplication(await getSupabase(), appId, linkTo);
  refresh();
  if ("error" in r) redirect(back(`artist=app-failed&why=${encodeURIComponent(r.error.slice(0, 160))}`));
  after(() => notifyArtistOfDecision(appId));
  redirect(back("artist=approved"));
}

/** Rejects an application with a note the artist sees (they can apply again). */
export async function rejectArtist(formData: FormData): Promise<{ error: string } | undefined> {
  await adminDb();
  const appId = String(formData.get("app_id") ?? "");
  const r = await rejectApplication(await getSupabase(), appId, String(formData.get("note") ?? ""));
  refresh();
  if ("error" in r) return { error: `Couldn't do that. ${r.error.slice(0, 160)}` };
  after(() => notifyArtistOfDecision(appId));
  redirect(back("artist=rejected"));
}
