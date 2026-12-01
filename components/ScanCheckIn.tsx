"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { checkInMessage, istTime, parseTicketCode, type CheckInStatus } from "@/lib/tickets";

type Tone = "ok" | "warn" | "bad";
type Result = { tone: Tone; text: string };
type Count = { checked_in: number; total: number };
type Detector = { detect: (src: CanvasImageSource) => Promise<{ rawValue: string }[]> };

const NOT_A_TICKET = "That isn't a cueD ticket";
/** The same QR (or code) is ignored for this long after a result, so one ticket held up isn't sent twice. */
const SAME_CODE_MS = 5000;
const RESULT_MS = 2000;
const SCAN_EVERY_MS = 200;

/**
 * Check-in tab: "Scan QR" opens the rear camera full screen. A cueD ticket QR checks the dancer in straight away
 * (POST /api/v1/studio/check-in: same rules as the ticket page), shows the result for 2 seconds, then keeps scanning.
 * Uses the browser's BarcodeDetector where there is one (Chrome on Android), else jsQR on canvas frames (iPhone).
 * Without a camera (or permission) the dancer's 10-character code can be typed instead.
 */
export function ScanCheckIn({ pickedId, workshops, initial, autoOpen = false }: {
  pickedId: string | null;
  /** This studio's workshops: id and a short label, for naming another workshop's ticket. */
  workshops: { id: string; label: string }[];
  initial: Count | null;
  autoOpen?: boolean;
}) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [camera, setCamera] = useState<"starting" | "on" | "denied" | "none">("starting");
  const [result, setResult] = useState<Result | null>(null);
  const [count, setCount] = useState<Count | null>(initial);
  const [manual, setManual] = useState("");
  const [busy, setBusy] = useState(false);
  const video = useRef<HTMLVideoElement>(null);
  const stream = useRef<MediaStream | null>(null);
  const recent = useRef(new Map<string, number>());
  const paused = useRef(false);
  const changed = useRef(false);
  const button = useRef<HTMLButtonElement>(null);

  const stopCamera = useCallback(() => {
    stream.current?.getTracks().forEach((t) => t.stop());
    stream.current = null;
    if (video.current) video.current.srcObject = null;
  }, []);

  const close = useCallback(() => {
    stopCamera();
    setOpen(false);
    setResult(null);
    // Show the new check-ins (with their times) in the list and on Registrations.
    if (changed.current) { changed.current = false; router.refresh(); }
    button.current?.focus();
  }, [router, stopCamera]);

  const refreshCount = useCallback(async () => {
    if (!pickedId) return;
    const r = await fetch(`/api/v1/studio/workshops/${pickedId}/attendees`).catch(() => null);
    const d = r?.ok ? await r.json().catch(() => null) : null;
    if (d && typeof d.checked_in === "number") setCount({ checked_in: d.checked_in, total: d.total });
  }, [pickedId]);

  /** Shows a result over the camera for about 2 seconds, pausing the scanner meanwhile. */
  const show = useCallback((r: Result) => {
    setResult(r);
    paused.current = true;
    window.setTimeout(() => { paused.current = false; setResult((cur) => (cur === r ? null : cur)); }, RESULT_MS);
  }, []);

  const checkIn = useCallback(async (raw: string) => {
    const code = parseTicketCode(raw);
    if (!code) { show({ tone: "bad", text: NOT_A_TICKET }); return; }
    setBusy(true);
    try {
      const res = await fetch("/api/v1/studio/check-in", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ code }) });
      const d = await res.json().catch(() => ({}));
      if (res.ok && d.status === "ok") {
        changed.current = true;
        const first = String(d.name ?? "Dancer").split(" ")[0];
        const other = d.workshop_id && d.workshop_id !== pickedId ? workshops.find((w) => w.id === d.workshop_id)?.label ?? "another workshop" : null;
        show({ tone: "ok", text: `${first} is checked in · ${istTime(d.checked_in_at ?? new Date().toISOString())}${other ? ` · ${other}` : ""}` });
        try { navigator.vibrate?.(120); } catch {}
        void refreshCount();
      } else if (res.ok && d.status === "already_checked_in") {
        show({ tone: "warn", text: checkInMessage({ status: "already_checked_in", name: d.name ?? null, checked_in_at: d.checked_in_at ?? null }) });
      } else {
        const status = d.error?.code as CheckInStatus | "invalid_code" | undefined;
        const text = status === "invalid_code" ? NOT_A_TICKET
          : status && status !== "ok" && status !== "already_checked_in" ? checkInMessage({ status, name: null, checked_in_at: null })
          : d.error?.message ?? "Couldn't check that ticket in. Try again.";
        show({ tone: "bad", text });
      }
    } catch {
      show({ tone: "bad", text: "Couldn't reach cueD. Check your connection and try again." });
    } finally {
      setBusy(false);
    }
  }, [pickedId, workshops, show, refreshCount]);

  // Camera and scanning loop, while the view is open.
  useEffect(() => {
    if (!open) return;
    let stopped = false;
    let timer = 0;
    const canvas = document.createElement("canvas");
    const ctx = canvas.getContext("2d", { willReadFrequently: true });
    let detector: Detector | null = null;
    let jsQR: typeof import("jsqr").default | null = null;

    async function decode(v: HTMLVideoElement): Promise<string | null> {
      if (detector) {
        const found = await detector.detect(v).catch(() => []);
        return found[0]?.rawValue ?? null;
      }
      if (!jsQR || !ctx || !v.videoWidth) return null;
      // Decode a centre square, scaled down: quicker, and that's where the viewfinder is.
      const side = Math.min(v.videoWidth, v.videoHeight);
      const size = Math.min(side, 640);
      canvas.width = canvas.height = size;
      ctx.drawImage(v, (v.videoWidth - side) / 2, (v.videoHeight - side) / 2, side, side, 0, 0, size, size);
      const img = ctx.getImageData(0, 0, size, size);
      return jsQR(img.data, size, size, { inversionAttempts: "dontInvert" })?.data ?? null;
    }

    async function tick() {
      if (stopped) return;
      const v = video.current;
      if (v && !paused.current && v.readyState >= 2) {
        const text = await decode(v);
        if (text && !stopped && !paused.current) {
          const key = parseTicketCode(text) ?? text;
          const last = recent.current.get(key) ?? 0;
          if (Date.now() - last > SAME_CODE_MS) {
            paused.current = true;
            await checkIn(text);
            recent.current.set(key, Date.now());
          }
        }
      }
      if (!stopped) timer = window.setTimeout(tick, SCAN_EVERY_MS);
    }

    (async () => {
      setCamera("starting");
      if (!navigator.mediaDevices?.getUserMedia) { setCamera("none"); return; }
      try {
        const s = await navigator.mediaDevices.getUserMedia({ video: { facingMode: { ideal: "environment" } }, audio: false });
        if (stopped) { s.getTracks().forEach((t) => t.stop()); return; }
        stream.current = s;
        const v = video.current!;
        v.srcObject = s;
        await v.play().catch(() => {});
        setCamera("on");
      } catch (e) {
        const name = (e as Error)?.name;
        setCamera(name === "NotAllowedError" || name === "SecurityError" ? "denied" : "none");
        return;
      }
      const BD = (window as unknown as { BarcodeDetector?: { new (o: { formats: string[] }): Detector; getSupportedFormats?: () => Promise<string[]> } }).BarcodeDetector;
      const formats: string[] = BD?.getSupportedFormats ? await BD.getSupportedFormats().catch(() => []) : [];
      if (BD && formats.includes("qr_code")) detector = new BD({ formats: ["qr_code"] });
      else jsQR = (await import("jsqr")).default;
      void tick();
    })();

    // Leaving the app or locking the phone turns the camera off.
    const onHide = () => { if (document.visibilityState === "hidden") close(); };
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") close(); };
    document.addEventListener("visibilitychange", onHide);
    window.addEventListener("pagehide", close);
    window.addEventListener("keydown", onKey);
    return () => {
      stopped = true;
      window.clearTimeout(timer);
      document.removeEventListener("visibilitychange", onHide);
      window.removeEventListener("pagehide", close);
      window.removeEventListener("keydown", onKey);
      stopCamera();
    };
  }, [open, checkIn, close, stopCamera]);

  // From the Registrations tab's "Scan" shortcut (?scan=1).
  useEffect(() => { if (autoOpen) setOpen(true); }, [autoOpen]);

  const tally = count && pickedId ? `${count.checked_in} / ${count.total} checked in` : null;

  return (
    <>
      <button ref={button} type="button" className="btn big scanbtn" onClick={() => { setOpen(true); void refreshCount(); }}>Scan QR</button>
      {open && (
        <div className="scanner" role="dialog" aria-modal="true" aria-label="Scan tickets">
          <video ref={video} className="scan-video" playsInline muted autoPlay aria-hidden="true" />
          <div className="scan-top">
            <span className="scan-count" aria-live="polite">{tally ?? "Scanning"}</span>
            <button type="button" className="scan-x" onClick={close}>Close</button>
          </div>
          {camera === "on" && <div className="scan-frame" aria-hidden="true" />}
          {camera === "on" && !result && <p className="scan-hint">Point at the dancer&apos;s ticket QR</p>}
          {camera === "starting" && <p className="scan-hint">Starting the camera…</p>}
          {(camera === "denied" || camera === "none") && (
            <div className="scan-help panel">
              <h2 className="formhead">{camera === "denied" ? "Camera is blocked" : "No camera found"}</h2>
              <p className="fine">{camera === "denied"
                ? "Allow the camera for getcued.in: tap the lock or ⓘ next to the address, set Camera to Allow, then tap Close and Scan QR again. On iPhone you can also go to Settings › Safari › Camera."
                : "This device has no camera we can use here. Type the dancer's ticket code instead."}</p>
              <form className="scan-manual" onSubmit={(e) => { e.preventDefault(); if (!busy) void checkIn(manual).then(() => setManual("")); }}>
                <label className="field">Ticket code<input id="scan-code" value={manual} onChange={(e) => setManual(e.target.value.toUpperCase())} maxLength={12} autoComplete="off" autoCapitalize="characters" spellCheck={false} placeholder="10 characters" inputMode="text" /></label>
                <button className="btn" type="submit" disabled={busy}>{busy ? "Checking in…" : "Check in"}</button>
              </form>
            </div>
          )}
          {result && <p className={`scan-result ${result.tone}`} role="status">{result.text}</p>}
        </div>
      )}
    </>
  );
}
