"use client";

import { useEffect } from "react";
import { noteLinkVisit } from "@/lib/link-source";

/** Counts a visit from a tracked link (?utm_source=…) once per tab session. Renders nothing. */
export function LinkVisit() {
  useEffect(() => { noteLinkVisit(); }, []);
  return null;
}
