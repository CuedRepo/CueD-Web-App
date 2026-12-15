"use client";

import { useEffect, useRef, useState } from "react";
import type { Workshop } from "@/lib/types";
import { artistNames } from "@/lib/collab";
import { sharePath, shareText, shareTitle } from "@/lib/share";
import { track } from "@/lib/track";
import { CopyButton } from "./CopyButton";
import { ShareIcon } from "./Icons";

/**
 * Shares a workshop's link (/w/{id}); chat apps show its card under it. Phones open their own share menu (WhatsApp,
 * Instagram, Messages…); on computers, and where there's no share menu, a small window has the link to copy.
 */
export function ShareButton({ w }: { w: Workshop }) {
  const [url, setUrl] = useState<string | null>(null);

  async function share() {
    const link = `${window.location.origin}${sharePath(w.id)}`;
    const phone = typeof navigator.share === "function" && window.matchMedia("(pointer: coarse)").matches;
    track("workshop_shared", w, { method: phone ? "share_menu" : "window" });
    if (!phone) { setUrl(link); return; }
    try {
      await navigator.share({ title: shareTitle(w), text: shareText(w), url: link });
    } catch (e) {
      // Closing the share menu isn't an error; anything else (e.g. blocked in an in-app browser) gets the window.
      if ((e as Error)?.name !== "AbortError") setUrl(link);
    }
  }

  return (
    <>
      <button type="button" className="sharebtn" onClick={share} aria-label={`Share ${artistNames(w)}'s workshop`}><ShareIcon /><span className="tip" aria-hidden="true">Share</span></button>
      {url && <ShareWindow w={w} url={url} onClose={() => setUrl(null)} />}
    </>
  );
}

function ShareWindow({ w, url, onClose }: { w: Workshop; url: string; onClose: () => void }) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => { ref.current?.showModal(); }, []);
  return (
    <dialog ref={ref} className="sheet sharesheet" onClose={onClose} aria-label="Share this workshop" onClick={(e) => { if (e.target === e.currentTarget) ref.current?.close(); }}>
      <div className="sharesheet-in">
        <h2>Share this workshop</h2>
        <p className="fine">{shareTitle(w)}</p>
        <label className="field">Link<input readOnly value={url} onFocus={(e) => e.currentTarget.select()} /></label>
        <div className="row">
          <CopyButton text={url} label="Copy link" />
          <a className="btn ghost sm" href={`https://wa.me/?text=${encodeURIComponent(`${shareText(w)}\n${url}`)}`} target="_blank" rel="noopener noreferrer">WhatsApp</a>
          <button type="button" className="btn ghost sm" onClick={() => ref.current?.close()}>Close</button>
        </div>
      </div>
    </dialog>
  );
}
