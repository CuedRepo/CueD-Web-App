const TZ = "Asia/Kolkata";

/** YYYY-MM-DD of an instant, in Bengaluru time. */
export const istDay = (iso: string | Date) =>
  new Intl.DateTimeFormat("en-CA", { timeZone: TZ, year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date(iso));

const noon = (day: string) => new Date(day + "T12:00:00+05:30");
export const fmtDay = (day: string) => noon(day).toLocaleDateString("en-IN", { timeZone: TZ, weekday: "short", day: "numeric", month: "short" });
export const fmtShort = (day: string) => noon(day).toLocaleDateString("en-IN", { timeZone: TZ, day: "numeric", month: "short" });
export const dayParts = (iso: string) => {
  const d = new Date(iso);
  const p = (o: Intl.DateTimeFormatOptions) => d.toLocaleDateString("en-IN", { timeZone: TZ, ...o }).toUpperCase();
  return { date: p({ day: "numeric" }), weekday: p({ weekday: "short" }), month: p({ month: "short" }) };
};

const clock = (d: Date) => {
  const [h, m] = new Intl.DateTimeFormat("en-GB", { timeZone: TZ, hour: "2-digit", minute: "2-digit", hourCycle: "h23" }).format(d).split(":").map(Number);
  return { time: `${((h + 11) % 12) + 1}${m ? ":" + String(m).padStart(2, "0") : ""}`, half: h < 12 ? "AM" : "PM" };
};
/** "6–8 PM", or "11 PM–1 AM" when the class crosses noon or midnight. */
export const fmtRange = (iso: string, minutes: number) => {
  const start = new Date(iso);
  const a = clock(start), b = clock(new Date(start.getTime() + minutes * 60_000));
  return a.half === b.half ? `${a.time}–${b.time} ${b.half}` : `${a.time} ${a.half}–${b.time} ${b.half}`;
};

/** Whole days from today (Bengaluru) to the given YYYY-MM-DD. */
export const daysFromToday = (day: string) =>
  Math.round((Date.parse(day + "T00:00:00Z") - Date.parse(istDay(new Date()) + "T00:00:00Z")) / 86_400_000);

export const addDays = (day: string, n: number) => new Date(Date.parse(day + "T00:00:00Z") + n * 86_400_000).toISOString().slice(0, 10);
/** Monday of the week containing the given YYYY-MM-DD. */
export const weekStart = (day: string) => addDays(day, -((new Date(day + "T00:00:00Z").getUTCDay() + 6) % 7));

export const fmtINR = (n: number | null) => (n == null ? "TBA" : n === 0 ? "Free" : "₹" + n.toLocaleString("en-IN"));
export const fmtHours = (minutes: number) => `${+(minutes / 60).toFixed(1)}h`;

/** "Title · ♪ Song" for listing rows. The song is left out when it's the same as the title (titles default to the song). */
export const workshopLine = (w: { title: string; song?: string | null }) =>
  w.song && w.song.trim().toLowerCase() !== w.title.trim().toLowerCase() ? `${w.title} · ♪ ${w.song}` : w.title;
