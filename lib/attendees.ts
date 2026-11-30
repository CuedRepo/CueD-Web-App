import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import { testBookingsAllowed } from "./bookings";

export type Attendee = {
  id: string; name: string; phone: string; email: string; age: number | null; ticket_code: string;
  status: "paid" | "test"; checked_in_at: string | null; created_at: string;
};

/**
 * Confirmed bookings for one workshop, by name. `db` is the caller's own client: row-level security on
 * bookings limits a studio to its own bookings (and lets the admin read all), so another studio's
 * workshop id simply returns nothing.
 */
export async function getAttendees(db: SupabaseClient, workshopId: string): Promise<Attendee[]> {
  const { data, error } = await db
    .from("bookings")
    .select("id, name, phone, email, age, ticket_code, status, checked_in_at, created_at")
    .eq("workshop_id", workshopId)
    .in("status", ["paid", "test"])
    .order("name");
  if (error) throw error;
  return (data ?? []) as Attendee[];
}

/** Name, phone (any part of the digits) or ticket code. */
export function matchesSearch(a: Attendee, q: string) {
  const s = q.trim().toLowerCase();
  if (!s) return true;
  const digits = s.replace(/\D/g, "");
  return a.name.toLowerCase().includes(s) || a.ticket_code.toLowerCase().includes(s) || (digits.length >= 3 && a.phone.replace(/\D/g, "").includes(digits));
}

const cell = (v: unknown) => {
  const s = v == null ? "" : String(v);
  // Quote every cell, and stop spreadsheet apps treating a value as a formula.
  return `"${(/^[=+\-@]/.test(s) ? `'${s}` : s).replace(/"/g, '""')}"`;
};

export function attendeesCsv(list: Attendee[]): string {
  const ist = (iso: string | null) => (iso ? new Date(iso).toLocaleString("en-IN", { timeZone: "Asia/Kolkata" }) : "");
  const rows = [["Name", "Phone", "Email", "Age", "Ticket", "Status", "Checked in (IST)", "Booked (IST)"]];
  for (const a of list) rows.push([a.name, a.phone, a.email, a.age == null ? "" : String(a.age), a.ticket_code, a.status === "test" ? (testBookingsAllowed ? "Pay at studio" : "Test") : "Paid", ist(a.checked_in_at), ist(a.created_at)]);
  return "﻿" + rows.map((r) => r.map(cell).join(",")).join("\r\n") + "\r\n";
}
