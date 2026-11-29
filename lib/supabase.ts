import { createServerClient } from "@supabase/ssr";
import { cookies } from "next/headers";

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
  role: "dancer" | "studio" | "admin";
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

export async function getViewer() {
  const supabase = await getSupabase();
  if (!supabase) return { user: null, profile: null };
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return { user: null, profile: null };
  const { data: profile } = await supabase
    .from("profiles")
    .select("role, studio_id, display_name, full_name, phone, age, avatar_url, favourite_styles")
    .eq("id", user.id)
    .maybeSingle();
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
