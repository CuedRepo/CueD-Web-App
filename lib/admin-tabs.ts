/** The admin page's tabs (/admin?tab=…). Each shows one part of the old single page and loads only its own data. */
export const ADMIN_TABS = [
  ["overview", "Overview"],
  ["listings", "Listings"],
  ["studios", "Studios"],
  ["artists", "Artists"],
  ["requests", "Requests"],
  ["coupons", "Coupons"],
  ["imports", "Imports"],
  ["videos", "Videos"],
  ["alerts", "Alerts"],
  ["links", "Links"],
  ["users", "Users"],
  ["about", "About page"],
  ["settings", "Settings"],
] as const;

export type AdminTab = (typeof ADMIN_TABS)[number][0];

const IDS = new Set<string>(ADMIN_TABS.map(([id]) => id));

/**
 * Result flags the admin actions add when they send you back (e.g. ?coupon=added), and the tab each belongs to.
 * So /admin?coupon=added opens Coupons even without ?tab=, and older links keep working.
 */
const FLAG_TAB: [string, AdminTab][] = [
  ["artist", "artists"], ["aq", "artists"], ["ast", "artists"], ["aphoto", "artists"],
  ["rqs", "requests"], ["rqstudio", "requests"],
  ["phone", "settings"],
  ["about", "about"],
  ["coupon", "coupons"],
  ["digest", "alerts"], ["digest_err", "alerts"],
  ["imp", "imports"], ["imp_err", "imports"], ["faces", "imports"],
  ["listing", "listings"],
  ["studio", "studios"], ["login", "studios"], ["teacher", "studios"],
];

/** Which tab to show: ?tab= when it's a real tab, else the tab a result flag belongs to, else Overview. */
export function adminTab(sp: Record<string, string | undefined>): AdminTab {
  if (sp.tab && IDS.has(sp.tab)) return sp.tab as AdminTab;
  for (const [flag, tab] of FLAG_TAB) if (sp[flag] != null) return tab;
  return "overview";
}

/** Old one-page anchors (/admin#artists in emails, bookmarks and tests) → the tab that section moved to. */
export const ANCHOR_TAB: Record<string, AdminTab> = {
  "#studios": "studios", "#artists": "artists", "#pending-apps": "artists", "#requests": "requests",
  "#signin": "settings", "#dancers": "users", "#coupons": "coupons", "#alerts": "alerts",
  "#imports": "imports", "#listings": "listings", "#test-bookings": "overview",
};
