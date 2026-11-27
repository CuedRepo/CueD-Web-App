import { openapi } from "@/lib/openapi";
import { ok, preflight } from "@/lib/api";

export const OPTIONS = preflight;
export const GET = () => ok(openapi);
