// One seat per dancer per workshop: how two bookings are matched. Safe to import anywhere (unit tested).

/** Last 10 digits, so +91 98765 43210 and 9876543210 count as the same phone. */
export const phoneKey = (p: string) => p.replace(/\D/g, "").slice(-10);

/** Same email (any case) or same 10-digit phone. */
export function sameDancer(a: { email: string; phone: string }, b: { email: string; phone: string }): boolean {
  if (a.email.trim().toLowerCase() === b.email.trim().toLowerCase()) return true;
  const pa = phoneKey(a.phone);
  return pa.length === 10 && pa === phoneKey(b.phone);
}
