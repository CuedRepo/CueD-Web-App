import "server-only";
import { redirect } from "next/navigation";
import type { SupabaseClient } from "@supabase/supabase-js";
import { getSupabase, getViewer } from "./supabase";
import { getMyArtist } from "./artist-accounts";
import { artistRedirect } from "./artist-guard";

/**
 * Every /artist page (except /artist/apply): approved artists only. Not signed in → /login?as=artist; studio and admin
 * logins → their own areas; anyone else (applying, pending, rejected, suspended) → /artist/apply.
 */
export async function requireArtistPage(here = "/artist") {
  const { user, profile } = await getViewer();
  const mine = user ? await getMyArtist(user.id) : null;
  const to = artistRedirect({ signedIn: !!user, role: profile?.role ?? null, artistStatus: mine?.artist.status ?? null }, here);
  if (to || !user || !mine) redirect(to ?? "/artist/apply");
  const db = (await getSupabase()) as unknown as SupabaseClient;
  return { user, profile, artist: mine.artist, contacts: mine.contacts, db };
}

/** Server actions in the artist area: the artist always comes from the login, never from the form. */
export async function requireArtistAction() {
  const { user, profile } = await getViewer();
  const mine = user ? await getMyArtist(user.id) : null;
  const db = await getSupabase();
  if (!db || artistRedirect({ signedIn: !!user, role: profile?.role ?? null, artistStatus: mine?.artist.status ?? null }) || !user || !mine) {
    redirect(user ? "/artist/apply" : "/login?as=artist");
  }
  return { db: db as unknown as SupabaseClient, userId: user.id, artist: mine.artist };
}
