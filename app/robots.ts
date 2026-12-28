import type { MetadataRoute } from "next";

// Always the canonical www host: the bare domain redirects to it, and sitemap URLs must not redirect.
const SITE = "https://www.getcued.in";

/** Search engines may crawl the public pages; sign-in, dashboards, tickets and the API stay out.
 * Rules match by prefix, so "/studio" (the studio login page) is written with $ to keep /studios crawlable. */
export default function robots(): MetadataRoute.Robots {
  return {
    rules: {
      userAgent: "*",
      allow: "/",
      disallow: ["/admin", "/dashboard", "/studio$", "/studio/", "/artist$", "/artist/", "/alerts/", "/me$", "/me/", "/login", "/auth", "/submit", "/t/", "/api/", "/unsubscribe"],
    },
    sitemap: `${SITE}/sitemap.xml`,
    host: SITE,
  };
}
