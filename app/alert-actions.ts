"use server";

import { cleanSource, normalizeEmail } from "@/lib/alerts";
import { subscribe, unsubscribe } from "@/lib/alerts-server";

/** `email` is what was typed, put back in the box after an error (React clears the form on submit). */
export type AlertState = { status: "idle" | "subscribed" | "already" | "invalid" | "error"; email?: string };

/** The sign-up box (components/AlertSignup.tsx). No login needed. */
export async function subscribeToAlerts(_prev: AlertState, form: FormData): Promise<AlertState> {
  // Bots fill every field; people never see this one.
  if (String(form.get("website") ?? "")) return { status: "subscribed" };
  const email = normalizeEmail(form.get("email"));
  if (!email) return { status: "invalid", email: String(form.get("email") ?? "").slice(0, 254) };
  const status = await subscribe(email, cleanSource(form.get("source")));
  return { status, email };
}

export type UnsubState = { done: boolean; failed?: boolean };

/** The button on /unsubscribe. */
export async function unsubscribeAlerts(_prev: UnsubState, form: FormData): Promise<UnsubState> {
  const ok = await unsubscribe(String(form.get("t") ?? ""));
  return ok ? { done: true } : { done: false, failed: true };
}
