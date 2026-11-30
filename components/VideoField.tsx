"use client";

import { useState } from "react";
import { parseVideo, type VideoKind } from "@/lib/video";
import { MediaUpload } from "./MediaUpload";

const MODES: [VideoKind, string][] = [["file", "Upload video"], ["youtube", "YouTube link"], ["instagram", "Instagram link"]];

/**
 * One video per workshop, from one of three sources. Only the chosen source's input is in the form, under the
 * name `video_url`; the server checks it again with parseVideo (lib/workshop-input.ts).
 */
export function VideoField({ defaultUrl, studioField }: { defaultUrl?: string | null; studioField?: string }) {
  const initial = defaultUrl ? parseVideo(defaultUrl) : null;
  // A draft from a failed save can hold a link we couldn't read: it goes back in the YouTube box to be fixed.
  const unread = defaultUrl && !initial ? defaultUrl : "";
  const [mode, setMode] = useState<VideoKind>(initial?.kind ?? (unread ? "youtube" : "file"));
  const [links, setLinks] = useState<Record<VideoKind, string>>({
    file: initial?.kind === "file" ? initial.src : "",
    youtube: initial?.kind === "youtube" ? defaultUrl ?? "" : unread,
    instagram: initial?.kind === "instagram" ? defaultUrl ?? "" : "",
  });
  const text = links[mode];
  const parsed = mode !== "file" && text.trim() ? parseVideo(text) : null;
  const wrongKind = parsed && parsed.kind !== mode;
  const bad = mode !== "file" && text.trim() !== "" && (!parsed || wrongKind);

  return (
    <div className="vfield field">
      <span id="video-label">Video</span>
      <div className="seg" role="group" aria-labelledby="video-label">
        {MODES.map(([k, label]) => (
          <button key={k} type="button" aria-pressed={mode === k} onClick={() => setMode(k)}>{label}</button>
        ))}
      </div>
      {mode === "file" ? (
        <MediaUpload kind="video" name="video_url" label="Video file" defaultUrl={links.file} studioField={studioField}
          hint="MP4 recommended, up to 50 MB. Short clips under 60 seconds work best." />
      ) : (
        <>
          <input id="video_url" name="video_url" type="text" inputMode="url" autoCapitalize="none" autoCorrect="off" spellCheck={false}
            placeholder={mode === "youtube" ? "youtube.com/watch?v=… or youtu.be/…" : "instagram.com/reel/…"}
            aria-label={mode === "youtube" ? "YouTube link" : "Instagram link"} aria-invalid={bad || undefined} aria-describedby="video-help"
            value={text} onChange={(e) => setLinks({ ...links, [mode]: e.target.value })} />
          <small id="video-help" className={bad ? "err" : "fine"} role={bad ? "alert" : undefined}>
            {bad
              ? wrongKind
                ? `That's a ${parsed!.kind === "youtube" ? "YouTube" : parsed!.kind === "instagram" ? "Instagram" : "video file"} link. Pick that option above.`
                : `That doesn't look like a ${mode === "youtube" ? "YouTube" : "Instagram"} link.`
              : mode === "instagram"
                ? "Instagram sometimes opens reels in its app. For a video that always plays on cueD, upload the clip or use YouTube."
                : "Paste the video or Shorts link. It plays right inside the workshop card."}
          </small>
          {parsed && !wrongKind && parsed.embed && (
            <div className={`vpreview${parsed.vertical ? " vertical" : ""}${parsed.kind === "instagram" ? " ig" : ""}`}>
              <iframe src={parsed.kind === "youtube" ? parsed.embed.replace("autoplay=1", "autoplay=0") : parsed.embed} title="Video preview" loading="lazy"
                allow="encrypted-media; picture-in-picture; fullscreen" allowFullScreen />
            </div>
          )}
        </>
      )}
    </div>
  );
}
