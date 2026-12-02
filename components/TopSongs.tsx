import Link from "next/link";
import type { TopSong } from "@/lib/artist-dashboard";
import { fmtDay, istDay } from "@/lib/format";

/**
 * The artist's songs with the biggest turnout, as labelled bars (best single workshop's spots filled), so they can run
 * a crowd favourite again: each links to Venues with the song filled in for the request.
 */
export function TopSongs({ songs }: { songs: TopSong[] }) {
  const top = Math.max(1, ...songs.map((s) => s.best));
  return (
    <figure className="panel chart topsongs">
      <figcaption className="chart-head">
        <span>Top {songs.length || 5} songs · by turnout</span>
        <b>{songs[0]?.song ?? "–"}</b>
        <span className="fine">{songs.length ? "Your crowd favourites. Run one again: request a hall for it." : ""}</span>
      </figcaption>
      {songs.length === 0 ? (
        <p className="fine chart-empty">Once your workshops have run, the songs that drew the biggest crowds show here.</p>
      ) : (
        <ol className="fill">
          {songs.map((s, i) => {
            const detail = `${s.best}${s.bestCapacity ? `/${s.bestCapacity}` : ""} at best · taught ${s.times}×${s.avgFillPercent != null ? ` · ${s.avgFillPercent}% full on average` : ""} · last ${fmtDay(istDay(s.last))}`;
            return (
              <li key={s.song} title={`${s.song}: ${detail}${s.studios.length ? ` · ${s.studios.join(", ")}` : ""}`}>
                <span className="fill-name"><b>{i + 1}. {s.song}</b> {s.studios.join(", ")}</span>
                <span className="fill-track" role="img" aria-label={`${s.best} dancers at best`}><span className="fill-bar d-artist" style={{ width: `${(s.best / top) * 100}%` }} /></span>
                <span className="fill-val">{detail}</span>
                <Link className="topsong-go" href={`/artist/venues?song=${encodeURIComponent(s.song)}`} aria-label={`Request a hall to run ${s.song} again`}>Run it again →</Link>
              </li>
            );
          })}
        </ol>
      )}
    </figure>
  );
}
