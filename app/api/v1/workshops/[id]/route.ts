import { getWorkshop } from "@/lib/data";
import { fail, ok, preflight } from "@/lib/api";

export const OPTIONS = preflight;

/** GET /api/v1/workshops/{id} */
export async function GET(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const w = await getWorkshop((await params).id);
  return w ? ok({ data: w }) : fail(404, "not_found", "Workshop not found.");
}
