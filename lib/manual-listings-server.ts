import "server-only";
import { timingSafeEqual } from "node:crypto";
import type { SupabaseClient } from "@supabase/supabase-js";
import { bookingUrlOf, manualKey, planPull, readPull, studioSlug, type HaveListing, type HaveStudio, type PlanRow } from "./manual-listings";

export type PullResult = { ok: boolean; rows: PlanRow[]; problems: string[]; added: number; studios_added: string[]; error?: string };

/** Whether a request carries the LISTINGS_TOKEN set in Vercel (for Claude adding listings from a pull). */
export function listingsTokenOk(header: string | null): boolean {
  const want = process.env.LISTINGS_TOKEN ?? "";
  const got = (header ?? "").replace(/^Bearer\s+/i, "");
  if (want.length < 24 || got.length !== want.length) return false;
  return timingSafeEqual(Buffer.from(got), Buffer.from(want));
}

/**
 * Checks a pull against cueD (what's new, already listed or different) and, with apply, adds the new classes: as
 * approved, unclaimed-studio listings (external_source "manual") with no price unless the pull gives one, booking
 * through the studio's own link or Instagram. A studio not on cueD yet is added as an unclaimed studio. Sending the
 * same pull twice adds nothing the second time. When the studio's own site later lists the class, its daily import
 * takes this listing over (lib/import-runner.ts) instead of adding a second one.
 */
export async function runPull(db: SupabaseClient, raw: unknown, apply: boolean, now = Date.now()): Promise<PullResult> {
  const { sessions, problems } = readPull(raw);
  const upcoming = sessions.filter((p) => Date.parse(p.starts_at) > now);
  if (upcoming.length < sessions.length) problems.push(`${sessions.length - upcoming.length} class(es) already started or over: skipped`);

  const { data: st, error: sErr } = await db.from("studios").select("id, slug, name, instagram, unclaimed");
  if (sErr) return { ok: false, rows: [], problems, added: 0, studios_added: [], error: sErr.message };
  const studios = (st ?? []) as (HaveStudio & { id: string; unclaimed: boolean | null })[];
  const from = new Date(now - 864e5).toISOString();
  const { data: ws, error: wErr } = await db.from("workshops")
    .select("id, starts_at, song, choreographer_name, studio:studios!inner(slug)")
    .eq("status", "approved").eq("is_sample", false).gte("starts_at", from).limit(2000);
  if (wErr) return { ok: false, rows: [], problems, added: 0, studios_added: [], error: wErr.message };
  const have: HaveListing[] = ((ws ?? []) as unknown as { id: string; starts_at: string; song: string | null; choreographer_name: string; studio: { slug: string } }[])
    .map((w) => ({ id: w.id, starts_at: w.starts_at, song: w.song, choreographer_name: w.choreographer_name, studio_slug: w.studio.slug }));

  const rows = planPull(upcoming, studios, have);
  const result: PullResult = { ok: true, rows, problems, added: 0, studios_added: [] };
  if (!apply) return result;

  // New studios first (unclaimed, so their listings show "Unclaimed" and book with the studio).
  const made = new Map<string, { id: string; slug: string; instagram: string | null }>();
  for (const r of rows.filter((x) => x.status === "new_studio")) {
    const key = r.studio.toLowerCase();
    if (made.has(key)) continue;
    let slug = studioSlug(r.studio);
    if (studios.some((x) => x.slug === slug)) slug = `${slug}-${Math.random().toString(36).slice(2, 6)}`;
    const name = (r.studio.split(/\s+[-–|]\s+/)[0] ?? r.studio).trim();
    const area = r.area?.split(",")[0]?.trim();
    const { data, error } = await db.from("studios")
      .insert({ slug, name, city_id: "bengaluru", area: area && !/^bengaluru|bangalore$/i.test(area) ? area : null, instagram: r.handle, unclaimed: true })
      .select("id, slug, instagram").single();
    if (error) { problems.push(`Couldn't add studio ${name}: ${error.message}`); continue; }
    made.set(key, data as { id: string; slug: string; instagram: string | null });
    result.studios_added.push(name);
  }

  const bySlug = new Map(studios.map((x) => [x.slug, x]));
  const stamp = new Date(now).toISOString();
  for (const r of rows) {
    if (r.status !== "new" && r.status !== "new_studio") continue;
    const studio = r.status === "new" ? bySlug.get(r.studio_slug!) : made.get(r.studio.toLowerCase());
    if (!studio) continue;
    const url = bookingUrlOf(r, studio.instagram);
    const row = {
      studio_id: studio.id, title: r.song, song: r.song, choreographer_name: r.artist,
      starts_at: r.starts_at, duration_minutes: r.duration_minutes ?? 120, price_inr: r.price_inr,
      registration_url: url, source_url: url, imported_at: stamp,
      status: "approved", is_sample: false, external_source: "manual", external_key: manualKey(studio.slug, r),
    };
    const { error } = await db.from("workshops").insert(row);
    if (error && error.code === "23505") continue; // same class sent before
    if (error) problems.push(`${r.artist} · ${r.song}: ${error.message}`);
    else { result.added++; r.studio_slug = studio.slug; }
  }
  return result;
}

