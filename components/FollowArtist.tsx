"use client";

import { useActionState } from "react";
import { followArtistAction, type FollowState } from "@/app/follow-actions";
import { PendingButton } from "./PendingButton";

const MSG: Record<FollowState["status"], string> = {
  idle: "",
  followed: "Done. If this is your first follow, tap the link in our email to confirm.",
  already: "You already follow this artist. We've got you.",
  invalid: "That email doesn't look right. Mind checking it?",
  error: "Couldn't follow just now. Please try again in a bit.",
};

/** "Follow <artist>": an email box, no login. An email when they have a new workshop, one a day at most. */
export function FollowArtist({ slug, name }: { slug: string; name: string }) {
  const [state, action] = useActionState(followArtistAction, { status: "idle" } as FollowState);
  const done = state.status === "followed" || state.status === "already";
  return (
    <div className="follow" id="follow">
      <p className="followcopy"><b>Follow {name}</b>Get an email when {name} has a new workshop, at any studio. No login, no spam.</p>
      {done ? (
        <p className="alertdone" role="status">✦ {MSG[state.status]}</p>
      ) : (
        <form action={action} className="alertform">
          <input type="hidden" name="slug" value={slug} />
          <input className="hp" type="text" name="website" tabIndex={-1} autoComplete="off" aria-hidden="true" />
          <label className="sr-only" htmlFor="follow-e">Your email</label>
          <input id="follow-e" type="email" name="email" required maxLength={254} key={state.email ?? ""} defaultValue={state.email} placeholder="you@email.com" autoComplete="email" inputMode="email" />
          <PendingButton className="btn" pendingText="Following…">Follow</PendingButton>
          {state.status !== "idle" && <p className="alerterr" role="alert">{MSG[state.status]}</p>}
        </form>
      )}
    </div>
  );
}
