const TZ = "Asia/Kolkata";

/** YYYY-MM-DD of an instant, in Bengaluru time. */
export const istDay = (iso: string | Date) =>
  new Intl.DateTimeFormat("en-CA", { timeZone: TZ, year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date(iso));

export const fmtDay = (day: string) =>
  new Date(day + "T12:00:00+05:30").toLocaleDateString("en-IN", { timeZone: TZ, weekday: "long", day: "numeric", month: "short" });

const fmtClock = (d: Date) =>
  d.toLocaleTimeString("en-IN", { timeZone: TZ, hour: "numeric", minute: "2-digit", hour12: true }).replace(/\s?(am|pm)/i, (m) => " " + m.trim().toLowerCase());

export const fmtRange = (iso: string, minutes: number) => {
  const start = new Date(iso);
  return `${fmtClock(start)} – ${fmtClock(new Date(start.getTime() + minutes * 60_000))}`;
};

/** Whole days from today (Bengaluru) to the given YYYY-MM-DD. */
export const daysFromToday = (day: string) =>
  Math.round((Date.parse(day + "T00:00:00Z") - Date.parse(istDay(new Date()) + "T00:00:00Z")) / 86_400_000);

export const fmtINR = (n: number | null) => (n == null ? "Price TBA" : n === 0 ? "Free" : "₹" + n.toLocaleString("en-IN"));
