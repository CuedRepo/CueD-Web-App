"use client";

import { useActionState } from "react";
import { pullListings, type PullState } from "@/app/admin/pull-actions";

const LABEL = { new: "New", listed: "Already listed", different: "Different", new_studio: "New studio" } as const;
const when = (iso: string) => new Date(iso).toLocaleString("en-IN", { timeZone: "Asia/Kolkata", weekday: "short", day: "numeric", month: "short", hour: "numeric", minute: "2-digit" });

/** Paste a pull (JSON of studios' Instagram posts), see what's new against cueD, then add the new ones. */
export function PullListings() {
  const [state, action, pending] = useActionState(pullListings, { text: "" } as PullState);
  const r = state.result;
  const adding = r ? r.rows.filter((x) => x.status === "new" || x.status === "new_studio").length : 0;
  return (
    <form action={action} style={{ display: "grid", gap: 10 }}>
      <textarea name="pull" rows={6} defaultValue={state.text} placeholder='{"studios": [...], "workshops": [...]}' style={{ fontFamily: "monospace", fontSize: 12 }} required />
      <div className="row">
        <button type="submit" className="btn ghost" name="go" value="check" disabled={pending}>{pending ? "Working…" : "Check"}</button>
        {r && !state.applied && adding > 0 && <button type="submit" className="btn" name="go" value="add" disabled={pending}>Add {adding} new</button>}
      </div>
      {state.error && <p className="err" role="alert">{state.error}</p>}
      {state.applied && r && <p className="ok" role="status">Added {r.added} listing{r.added === 1 ? "" : "s"}{r.studios_added.length ? ` and studio ${r.studios_added.join(", ")}` : ""}.</p>}
      {r?.problems.map((p) => <p key={p} className="fine" style={{ margin: 0 }}>{p}</p>)}
      {r && r.rows.length > 0 && (
        <div className="tablewrap" style={{ marginTop: 0 }}><table>
          <thead><tr><th></th><th>When</th><th>Studio</th><th>Artist</th><th>Song</th><th>Note</th></tr></thead>
          <tbody>{r.rows.map((x) => (
            <tr key={`${x.studio}|${x.starts_at}|${x.song}`}><td>{LABEL[x.status]}</td><td>{when(x.starts_at)}</td><td>{x.studio}</td><td>{x.artist}</td><td>{x.song}</td><td>{x.note ?? ""}</td></tr>
          ))}</tbody>
        </table></div>
      )}
    </form>
  );
}
