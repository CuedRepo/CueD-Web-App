import type { NextConfig } from "next";

// Supabase shows its API URL with "/rest/v1/" on the end. The client libraries add that path
// themselves, so keep only the base address (https://xxxx.supabase.co), whatever was pasted.
const supabaseUrl = (process.env.NEXT_PUBLIC_SUPABASE_URL ?? "").trim().replace(/\/+$/, "").replace(/\/(rest|auth)\/v1$/, "");

const nextConfig: NextConfig = {
  env: supabaseUrl ? { NEXT_PUBLIC_SUPABASE_URL: supabaseUrl } : {},
};

export default nextConfig;
