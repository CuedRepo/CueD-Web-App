"use server";

import { normalizeEmail } from "@/lib/alerts";
import { headers } from "next/headers";
import { followArtist } from "@/lib/alerts-server";
import { allowEmail } from "@/lib/email-limit";
import { artistFacts, cleanSlug } from "@/lib/artist-pages";
import { findArtist, getArtistWorkshops } from "@/lib/data";

/** `email` is what was typed, put back in the box after an error (React clears the form on submit). */
export type FollowState = { status: "idle" | "followed" | "already" | "invalid" | "error"; email?: string };

/** The Follow box on an artist's page (components/FollowArtist.tsx). No login needed. */
export async function followArtistAction(_prev: FollowState, form: FormData): Promise<FollowState> {
  // Bots fill every field; people never see this one.
  if (String(form.get("website") ?? "")) return { status: "followed" };
  const email = normalizeEmail(form.get("email"));
  if (!email) return { status: "invalid", email: String(form.get("email") ?? "").slice(0, 254) };
  // The artist comes from the page's slug, checked against real workshops, so nobody can follow a made-up name.
  const slug = cleanSlug(form.get("slug"));
  const name = slug ? artistFacts(await getArtistWorkshops(slug), slug)?.name ?? (await findArtist(slug))?.name : null;
  if (!slug || !name) return { status: "error", email };
  // Shares the sign-up box's limit: one visitor can't follow with many addresses (lib/email-limit.ts).
  if (!(await allowEmail("welcome", await headers(), email))) return { status: "error", email };
  const status = await followArtist(email, name, slug);
  return { status, email };
}
