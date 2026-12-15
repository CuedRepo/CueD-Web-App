import "server-only";
import { cache } from "react";
import { getAdminSupabase } from "@/lib/admin";
import { anonClient } from "@/lib/auth";

/**
 * Site-wide switches the admin flips on the admin page (table site_settings, migration 0041).
 * phone_signin: SMS sign-in on the login page. Off unless an admin turns it on, and off if the table is missing.
 */
export const phoneSignInOn = cache(async (): Promise<boolean> => {
  if (!process.env.NEXT_PUBLIC_SUPABASE_URL) return false;
  const db = getAdminSupabase() ?? anonClient();
  const { data, error } = await db.from("site_settings").select("value").eq("key", "phone_signin").maybeSingle();
  if (error || !data) return false;
  return data.value === true;
});

/** Whether the site_settings table exists yet (migration 0041), so the admin page can say to run it. */
export async function siteSettingsReady(): Promise<boolean> {
  const db = getAdminSupabase();
  if (!db) return false;
  const { error } = await db.from("site_settings").select("key").limit(1);
  return !error;
}

/** Turns phone sign-in on or off. The caller must already have checked that the user is an admin. */
export async function setPhoneSignIn(on: boolean, userId: string): Promise<boolean> {
  const db = getAdminSupabase();
  if (!db) return false;
  const { error } = await db.from("site_settings")
    .upsert({ key: "phone_signin", value: on, updated_at: new Date().toISOString(), updated_by: userId });
  return !error;
}
