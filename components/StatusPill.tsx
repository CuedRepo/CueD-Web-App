import { statusPill, type TimedSeats } from "@/lib/booking-status";

/** Live / On now / Full / Over / Hidden, for the studio dashboard and /admin. */
export function StatusPill({ w }: { w: TimedSeats & { status?: string } }) {
  const p = statusPill(w);
  const title = p.label === "Over" ? "Already happened. Dancers see \"Class is over\" until midnight, then it leaves the site." : undefined;
  return <span className={`pill ${p.tone}`} title={title}>{p.label}</span>;
}
