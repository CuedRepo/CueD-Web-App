import { createServerClient } from "@supabase/ssr";
import { cookies } from "next/headers";
import type { User } from "@supabase/supabase-js";

/** Sign in with Apple stays hidden until it's set up in Supabase (needs a paid Apple developer account). */
export const appleSignIn = process.env.NEXT_PUBLIC_APPLE_SIGNIN === "1";

export const supabaseConfigured = Boolean(
  process.env.NEXT_PUBLIC_SUPABASE_URL && process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY,
);

/** Server-side Supabase client bound to the request's auth cookies. */
export async function getSupabase() {
  if (!supabaseConfigured) return null;
  const cookieStore = await cookies();
  return createServerClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!, {
    cookies: {
      getAll: () => cookieStore.getAll(),
      setAll: (list) => {
        try {
          list.forEach(({ name, value, options }) => cookieStore.set(name, value, options));
        } catch {
          // Called from a Server Component: cookies are refreshed by middleware instead.
        }
      },
    },
  });
}

export type Profile = {
  /** "user" was called "dancer" before migration 0011; getViewer maps the old name. */
  role: "user" | "studio" | "admin";
  studio_id: string | null;
  display_name: string | null;
  full_name: string | null;
  phone: string | null;
  age: number | null;
  avatar_url: string | null;
  favourite_styles: string[];
};

/** Emails listed in the ADMIN_EMAILS env var (comma-separated), lower-cased. */
export const adminEmails = () =>
  (process.env.ADMIN_EMAILS ?? "").split(",").map((e) => e.trim().toLowerCase()).filter(Boolean);

/**
 * Creates the profile row for a signed-in account if it's missing, as the sign-up trigger would.
 * Without the row, profile saves silently change nothing and the account is missing from admin lists.
 * Returns true if the row exists afterwards.
 */
export async function ensureProfile(user: User): Promise<boolean> {
  const { getAdminSupabase } = await import("./admin");
  const db = getAdminSupabase();
  if (!db) return false;
  const meta = user.user_metadata ?? {};
  const { error } = await db.from("profiles").upsert({
    id: user.id,
    email: user.email?.toLowerCase() ?? null,
    full_name: meta.full_name ?? meta.name ?? null,
    avatar_url: meta.avatar_url ?? meta.picture ?? null,
    auth_provider: user.app_metadata?.provider ?? (user.phone ? "phone" : "email"),
  }, { onConflict: "id", ignoreDuplicates: true });
  if (!error) return true;
  // Older databases (before migration 0010) have no email/provider columns: create the bare row.
  return !(await db.from("profiles").upsert({ id: user.id }, { onConflict: "id", ignoreDuplicates: true })).error;
}

/** Role values for ordinary accounts: "user", plus "dancer" from before migration 0011. */
export const USER_ROLES = ["user", "dancer"];

export async function getViewer() {
  const supabase = await getSupabase();
  if (!supabase) return { user: null, profile: null };
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return { user: null, profile: null };
  const FIELDS = "role, studio_id, display_name, full_name, phone, age, avatar_url, favourite_styles";
  let { data: profile } = await supabase.from("profiles").select(FIELDS).eq("id", user.id).maybeSingle();
  if (!profile && (await ensureProfile(user))) {
    ({ data: profile } = await supabase.from("profiles").select(FIELDS).eq("id", user.id).maybeSingle());
  }
  if (profile && (profile.role as string) === "dancer") profile = { ...profile, role: "user" }; // before migration 0011
  // ADMIN_EMAILS (comma-separated) get the site-admin role the first time they sign in.
  if (profile && profile.role !== "admin" && user.email && adminEmails().includes(user.email.toLowerCase())) {
    const { getAdminSupabase } = await import("./admin");
    const db = getAdminSupabase();
    if (db && !(await db.from("profiles").update({ role: "admin", studio_id: null }).eq("id", user.id)).error) {
      return { user, profile: { ...(profile as Profile), role: "admin" as const, studio_id: null } };
    }
  }
  return { user, profile: profile as Profile | null };
}
