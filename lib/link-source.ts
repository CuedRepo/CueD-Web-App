// Where a visit came from, read from a tracked link such as getcued.in/?utm_source=instagram&utm_campaign=riya-reel.
// Kept in sessionStorage for the tab's session (no cookies), and sent with the visit and Book events (lib/track.ts).

export type LinkSource = { source: string; campaign: string | null };
export type LinkEventKind = "visit" | "book_click" | "booking_started" | "booking_done";
export const LINK_EVENT_KINDS: readonly LinkEventKind[] = ["visit", "book_click", "booking_started", "booking_done"];

/** Lowercase letters, digits, - and _ only (spaces become -), or null when nothing is left. */
export function cleanTag(v: unknown, max: number): string | null {
  if (typeof v !== "string") return null;
  const s = v.trim().toLowerCase().replace(/[\s.]+/g, "-").replace(/[^a-z0-9_-]/g, "").replace(/-+/g, "-").slice(0, max);
  return s.replace(/^-|-$/g, "") || null;
}

/** The tracked link's source and campaign in a query string, or null when the link carries none. */
export function sourceFromSearch(search: string): LinkSource | null {
  const q = new URLSearchParams(search);
  const source = cleanTag(q.get("utm_source") ?? q.get("src"), 60);
  if (!source) return null;
  return { source, campaign: cleanTag(q.get("utm_campaign") ?? q.get("c"), 80) };
}

/** The link to share for a campaign, e.g. linkFor("https://www.getcued.in", "riya-reel"). */
export function linkFor(site: string, campaign: string, source = "instagram"): string {
  const c = cleanTag(campaign, 80);
  return `${site}/?utm_source=${source}${c ? `&utm_campaign=${c}` : ""}`;
}

const KEY = "cued:src";

/** In the browser: the source saved for this tab, or null. */
export function savedSource(): LinkSource | null {
  try {
    const raw = sessionStorage.getItem(KEY);
    return raw ? (JSON.parse(raw) as LinkSource) : null;
  } catch { return null; }
}

/** Sends one event to /api/track. Never throws; works while the page is navigating away (sendBeacon). */
export function sendLinkEvent(kind: LinkEventKind, extra: { workshop_id?: string; studio_slug?: string } = {}, src = savedSource()): void {
  try {
    const body = JSON.stringify({ kind, source: src?.source ?? "direct", campaign: src?.campaign ?? null, ...extra });
    const blob = new Blob([body], { type: "application/json" });
    if (!navigator.sendBeacon?.("/api/track", blob)) void fetch("/api/track", { method: "POST", body, headers: { "content-type": "application/json" }, keepalive: true });
  } catch {
    // Counting must never break the page.
  }
}

/** On page load: if the address is a tracked link, remember its source for the session and count one visit. */
export function noteLinkVisit(): void {
  try {
    const src = sourceFromSearch(window.location.search);
    if (!src) return;
    const prev = savedSource();
    sessionStorage.setItem(KEY, JSON.stringify(src));
    if (prev?.source === src.source && prev?.campaign === src.campaign) return; // a reload: already counted
    sendLinkEvent("visit", {}, src);
  } catch {
    // Private mode without storage: skip.
  }
}
