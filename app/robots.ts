import type { MetadataRoute } from "next";

const SITE = process.env.NEXT_PUBLIC_SITE_URL ?? "https://www.getcued.in";

/** Search engines may crawl the public pages; sign-in, dashboards, tickets and the API stay out.
 * Rules match by prefix, so "/studio" (the studio login page) is written with $ to keep /studios crawlable. */
export default function robots(): MetadataRoute.Robots {
  return {
    rules: {
      userAgent: "*",
      allow: "/",
      disallow: ["/admin", "/dashboard", "/studio$", "/studio/", "/artist", "/me$", "/me/", "/login", "/auth", "/submit", "/t/", "/api/", "/unsubscribe"],
    },
    sitemap: `${SITE}/sitemap.xml`,
    host: SITE,
  };
}
