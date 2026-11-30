import { fmtDay, istDay } from "@/lib/format";
import type { FillRow } from "@/lib/analytics";

/** How full each upcoming workshop is: one bar per workshop, filled spots against capacity. */
export function FillChart({ rows }: { rows: FillRow[] }) {
  const withCap = rows.filter((r) => r.capacity);
  const filled = withCap.reduce((n, r) => n + Math.min(r.filled, r.capacity!), 0);
  const cap = withCap.reduce((n, r) => n + r.capacity!, 0);
  return (
    <figure className="panel chart">
      <figcaption className="chart-head">
        <span>Spots filled · upcoming</span>
        <b>{cap ? `${Math.round((filled / cap) * 100)}%` : "–"}</b>
        <span className="fine">{cap ? `${filled} of ${cap} spots across ${withCap.length} workshop${withCap.length === 1 ? "" : "s"}` : "Set a capacity on a workshop to see this"}</span>
      </figcaption>
      {rows.length === 0 ? (
        <p className="fine chart-empty">No upcoming live workshops. Publish one to track how it fills.</p>
      ) : (
        <ul className="fill">
          {rows.map((r) => {
            const pct = r.capacity ? Math.min(100, (r.filled / r.capacity) * 100) : 0;
            const full = r.capacity != null && r.filled >= r.capacity;
            const value = r.capacity ? `${r.filled} / ${r.capacity}` : `${r.filled} booked`;
            return (
              <li key={r.id} title={`${r.title}: ${value}${r.capacity ? ` (${Math.round(pct)}%)` : ", no capacity set"}`}>
                <span className="fill-name"><b>{r.name}</b> {fmtDay(istDay(r.when))}</span>
                {r.capacity ? (
                  <span className="fill-track" role="img" aria-label={`${Math.round(pct)}% full`}>
                    <span className="fill-bar" style={{ width: `${pct}%` }} />
                  </span>
                ) : (
                  <span className="fill-track none">No capacity set</span>
                )}
                <span className="fill-val">{value}{full && <em> · Full</em>}</span>
              </li>
            );
          })}
        </ul>
      )}
    </figure>
  );
}
