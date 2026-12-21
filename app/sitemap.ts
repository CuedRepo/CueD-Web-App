import type { MetadataRoute } from "next";
import { getStudios, getUpcomingWorkshops } from "@/lib/data";
import { artistRow } from "@/lib/artist-pages";
import { getPublicRegulars } from "@/lib/regulars-public";

// Always the canonical www host: the bare domain redirects to it, and sitemap URLs must not redirect.
const SITE = "https://www.getcued.in";

// Rebuilt at most once an hour, so new studios show up without a deploy.
export const revalidate = 3600;

/** Public pages only: home (this week's workshops), artists, studios, regular classes, about and the policy pages. */
export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const now = new Date();
  const pages: MetadataRoute.Sitemap = [
    { url: `${SITE}/`, lastModified: now, changeFrequency: "daily", priority: 1 },
    { url: `${SITE}/artists`, lastModified: now, changeFrequency: "daily", priority: 0.8 },
    { url: `${SITE}/studios`, lastModified: now, changeFrequency: "weekly", priority: 0.8 },
    { url: `${SITE}/regulars`, lastModified: now, changeFrequency: "weekly", priority: 0.7 },
    { url: `${SITE}/about`, changeFrequency: "monthly", priority: 0.4 },
    ...["contact", "privacy", "terms", "refunds"].map((p) => ({ url: `${SITE}/${p}`, changeFrequency: "yearly" as const, priority: 0.2 })),
  ];
  // If the database can't be reached, still serve the fixed pages rather than an error.
  const [studios, regulars, workshops] = await Promise.all([
    getStudios().catch(() => []),
    getPublicRegulars().catch(() => []),
    getUpcomingWorkshops().catch(() => []),
  ]);
  // Artists teaching soon (their pages list every studio's classes).
  for (const a of artistRow(workshops.filter((w) => !w.is_sample), 0, 500)) {
    pages.push({ url: `${SITE}/artists/${encodeURIComponent(a.slug)}`, lastModified: now, changeFrequency: "daily", priority: 0.6 });
  }
  // The internal test studio is not a real listing.
  const isTest = (name: string) => /^test\b/i.test(name.trim());
  for (const s of studios) {
    if (!s.slug || isTest(s.name)) continue;
    pages.push({ url: `${SITE}/studios/${s.slug}`, lastModified: now, changeFrequency: "daily", priority: 0.7 });
  }
  for (const r of regulars) {
    if (!r.studio.slug || isTest(r.studio.name)) continue;
    pages.push({ url: `${SITE}/regulars/${r.studio.slug}`, lastModified: now, changeFrequency: "weekly", priority: 0.5 });
  }
  return pages;
}
