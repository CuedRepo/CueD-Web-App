import type { Choreo } from "@/lib/artist-pages";

/** An artist's choreo videos (lib/artist-pages.ts choreos): players that start only when tapped. */
export function ChoreoGrid({ items, artist }: { items: Choreo[]; artist: string }) {
  return (
    <div className="choreos">
      {items.map((c) => {
        const label = `${artist}${c.song ? ` · ${c.song}` : ""}`;
        const v = c.video;
        return (
          <figure key={c.url} className={`choreo ${v.kind}${v.vertical ? " vertical" : ""}`}>
            {v.kind === "youtube" ? (
              // The card's player autoplays after a tap; here many sit side by side, so none starts by itself.
              <iframe src={v.embed!.replace(/([?&])autoplay=1&?/, "$1").replace(/[?&]$/, "")} title={`${label} on YouTube`} loading="lazy"
                allow="encrypted-media; picture-in-picture; fullscreen" allowFullScreen referrerPolicy="strict-origin-when-cross-origin" />
            ) : v.kind === "instagram" ? (
              <div className="igframe"><iframe src={v.embed} title={`${label} on Instagram`} loading="lazy" scrolling="no" allow="encrypted-media; picture-in-picture" allowFullScreen /></div>
            ) : (
              <video src={v.src} controls preload="metadata" playsInline />
            )}
            <figcaption>{c.song ? <>&#9834; {c.song}</> : "Choreo"}<span>{c.studio}</span></figcaption>
          </figure>
        );
      })}
    </div>
  );
}
