import type { NextConfig } from "next";

// Supabase shows its API URL with "/rest/v1/" on the end. The client libraries add that path
// themselves, so keep only the base address (https://xxxx.supabase.co), whatever was pasted.
const supabaseUrl = (process.env.NEXT_PUBLIC_SUPABASE_URL ?? "").trim().replace(/\/+$/, "").replace(/\/(rest|auth)\/v1$/, "");

// Finding faces on posters (lib/poster-focus-run.ts) loads TensorFlow.js, its WebAssembly files and the face model
// from node_modules at run time, so they aren't bundled, and the routes that use them ship those files.
const FACE_FILES = [
  "./node_modules/@vladmandic/face-api/model/ssd_mobilenetv1_model*",
  "./node_modules/@tensorflow/tfjs-backend-wasm/dist/*.wasm",
];

const nextConfig: NextConfig = {
  env: supabaseUrl ? { NEXT_PUBLIC_SUPABASE_URL: supabaseUrl } : {},
  serverExternalPackages: ["@vladmandic/face-api", "@tensorflow/tfjs", "@tensorflow/tfjs-backend-wasm", "sharp"],
  outputFileTracingIncludes: {
    "/admin": FACE_FILES,
    "/api/cron/import-vins": FACE_FILES,
    "/api/cron/import-danceinn": FACE_FILES,
  },
};

export default nextConfig;
