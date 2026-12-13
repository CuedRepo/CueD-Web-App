// Runs in the browser before the app starts (Next.js 15.3+). Starts PostHog product analytics when
// NEXT_PUBLIC_POSTHOG_KEY is set; without it nothing loads. Events go through /ingest on our own domain (rewritten to
// PostHog in next.config.ts), so ad blockers don't drop them. Custom events: lib/track.ts.
import posthog from "posthog-js";

const key = process.env.NEXT_PUBLIC_POSTHOG_KEY;
if (key) {
  posthog.init(key, {
    api_host: "/ingest",
    ui_host: process.env.NEXT_PUBLIC_POSTHOG_HOST?.includes("eu.") ? "https://eu.posthog.com" : "https://us.posthog.com",
    // Page views on every route change (the app router changes pages without a reload), and leaving pages.
    capture_pageview: "history_change",
    capture_pageleave: true,
    // Anonymous visitors aren't stored as people (cheaper, and nothing personal is kept).
    person_profiles: "identified_only",
    // If session replay is ever turned on in PostHog: never record what's typed (names, phones, emails).
    session_recording: { maskAllInputs: true },
  });
}
