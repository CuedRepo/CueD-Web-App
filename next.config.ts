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

// PostHog (instrumentation-client.ts) sends events to /ingest on our own domain, passed on to PostHog here, so ad
// blockers don't drop them. NEXT_PUBLIC_POSTHOG_HOST picks the region (default US; EU: https://eu.i.posthog.com).
const posthogHost = (process.env.NEXT_PUBLIC_POSTHOG_HOST || "https://us.i.posthog.com").replace(/\/+$/, "");
const posthogAssets = posthogHost.replace("://eu.i.", "://eu-assets.i.").replace("://us.i.", "://us-assets.i.");

const nextConfig: NextConfig = {
  env: supabaseUrl ? { NEXT_PUBLIC_SUPABASE_URL: supabaseUrl } : {},
  async rewrites() {
    return [
      { source: "/ingest/static/:path*", destination: `${posthogAssets}/static/:path*` },
      { source: "/ingest/array/:path*", destination: `${posthogAssets}/array/:path*` },
      { source: "/ingest/:path*", destination: `${posthogHost}/:path*` },
    ];
  },
  // PostHog's API paths end in "/"; don't redirect them.
  skipTrailingSlashRedirect: true,
  // Admin → About page sends founder photos with the form (shrunk in the browser first). Vercel caps a request at 4.5 MB.
  experimental: { serverActions: { bodySizeLimit: "4mb" } },
  serverExternalPackages: ["@vladmandic/face-api", "@tensorflow/tfjs", "@tensorflow/tfjs-backend-wasm", "sharp"],
  outputFileTracingIncludes: {
    // Fonts for the shared-link picture (app/w/[id]/card.jpg); a plain "[id]" would be read as a pattern.
    "/w/**": ["./node_modules/@fontsource/inter/files/inter-latin*-{500,800}-normal.woff"],
    // The site-wide link preview (app/opengraph-image.tsx).
    "/opengraph-image": ["./node_modules/@fontsource/inter/files/inter-latin-{500,800}-normal.woff"],
    "/admin": FACE_FILES,
    "/api/cron/import-vins": FACE_FILES,
    "/api/cron/import-danceinn": FACE_FILES,
  },
};

export default nextConfig;
