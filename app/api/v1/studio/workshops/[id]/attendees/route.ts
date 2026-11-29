import { NextResponse } from "next/server";
import { fail, ok, preflight, requireStudio } from "@/lib/api";
import { attendeesCsv, getAttendees } from "@/lib/attendees";
import { ticketUrl } from "@/lib/tickets";

export const OPTIONS = preflight;

/**
 * GET /api/v1/studio/workshops/{id}/attendees — confirmed bookings for one of this studio's workshops:
 * name, phone, email, age, ticket code, status and check-in time. `?format=csv` downloads a spreadsheet.
 */
export async function GET(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const c = await requireStudio(req);
  if (c instanceof NextResponse) return c;
  const id = (await params).id;
  const { data: w } = await c.db.from("workshops").select("id, title, choreographer_name, starts_at").eq("id", id).eq("studio_id", c.studioId).maybeSingle();
  if (!w) return fail(404, "not_found", "Workshop not found.");
  const list = await getAttendees(c.db, id);
  if (new URL(req.url).searchParams.get("format") === "csv") {
    const day = new Date(w.starts_at as string).toLocaleDateString("en-CA", { timeZone: "Asia/Kolkata" });
    const name = `${day}-${String(w.choreographer_name).replace(/[^\w-]+/g, "-")}-attendees.csv`.replace(/-+/g, "-");
    return new Response(attendeesCsv(list), {
      headers: { "content-type": "text/csv; charset=utf-8", "content-disposition": `attachment; filename="${name}"`, "cache-control": "no-store" },
    });
  }
  return ok({
    workshop: w,
    checked_in: list.filter((a) => a.checked_in_at).length,
    total: list.length,
    data: list.map((a) => ({ ...a, ticket_url: ticketUrl(a.ticket_code) })),
  });
}
