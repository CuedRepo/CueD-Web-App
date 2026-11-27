import type { Workshop } from "@/lib/types";
import { fmtINR, fmtRange } from "@/lib/format";

export function WorkshopCard({ w, children }: { w: Workshop; children?: React.ReactNode }) {
  const hours = w.duration_minutes / 60;
  return (
    <article className="card">
      <div className="crow">
        <span className="time">{fmtRange(w.starts_at, w.duration_minutes)}</span>
        <span className={`badge ${w.is_sample ? "sample" : "real"}`}>{w.is_sample ? "Sample" : "Verified"}</span>
      </div>
      <h3>{w.title}</h3>
      <div className="who">
        with <strong>{w.choreographer_name}</strong> · {w.studio.name}
        {w.studio.area ? `, ${w.studio.area}` : ""}
      </div>
      <div className="meta">
        <span className="style">{w.style}</span>
        <span>{w.level}</span>
        <span>{hours} hr{hours > 1 ? "s" : ""}</span>
      </div>
      <div className="cfoot">
        <span className="price">{fmtINR(w.price_inr)}</span>
        {children ??
          (w.registration_url ? (
            <a className="btn" href={w.registration_url} target="_blank" rel="noopener noreferrer">
              Register on official page ↗
            </a>
          ) : (
            <span className="btn" aria-disabled="true" title="No registration link yet">
              Link coming soon
            </span>
          ))}
      </div>
    </article>
  );
}
