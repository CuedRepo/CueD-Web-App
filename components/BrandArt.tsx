/* eslint-disable @next/next/no-img-element -- decorative art from /public/brand, sized by CSS */
import Link from "next/link";
import { Stunt, type StuntPose } from "./Stunt";

/** The collage on the right of the home hero: pinned posters, stickers and a white dancer mid-leap. Phones get only the dancer. */
export function HeroArt() {
  return (
    <div className="heroart" aria-hidden="true">
      <img className="ha-poster ha-a" src="/brand/dance-up.webp" alt="" />
      <img className="ha-poster ha-b" src="/brand/red-dancer.webp" alt="" />
      <img className="ha-sticker ha-star" src="/brand/star-halftone.webp" alt="" />
      <img className="ha-sticker ha-phones" src="/brand/headphones.webp" alt="" />
      <img className="ha-script" src="/brand/dance-script.webp" alt="" />
      <Stunt pose="leap" ghosts={2} motion="bob" className="ha-fig" />
    </div>
  );
}

/** A small white dancer for the corner of a page hero (sign in, studios). */
export function HeroStunt({ pose, sticker }: { pose: StuntPose; sticker?: "camera" | "star-stitched" | "headphones" }) {
  return (
    <div className="herostunt" aria-hidden="true">
      {sticker && <img className={`hs-sticker hs-${sticker}`} src={`/brand/${sticker}.webp`} alt="" />}
      <Stunt pose={pose} ghosts={2} motion="sway" className="hs-fig" />
    </div>
  );
}

/** The band near the bottom of the home page: a moving line of words, posters and stunt figures. */
export function MoveBand() {
  const words = ["Flare", "Freeze", "Headspin", "Leap", "Repeat"];
  return (
    <section className="moveband" aria-label="cueD">
      <div className="mb-marquee" aria-hidden="true">
        <div>{[0, 1].map((k) => <span key={k}>{words.map((w) => <span key={w}>{w}<i>✶</i></span>)}</span>)}</div>
      </div>
      <div className="wrap mb-grid">
        <div className="mb-copy">
          <h2>Learn it from the artist. <span>Film it the same night.</span></h2>
          <p>Every dance workshop in Bengaluru, in one place: who&apos;s teaching, which song, which studio, and how full it is.</p>
          <Link className="btn mb-cta" href="/studios">Find a studio near you →</Link>
        </div>
        <div className="mb-tiles" aria-hidden="true">
          <figure className="mb-tile t1"><img src="/brand/sound.webp" alt="" loading="lazy" /></figure>
          <figure className="mb-tile t2"><img src="/brand/red-star-blur.webp" alt="" loading="lazy" /><Stunt pose="headspin" ghosts={3} motion="spin" className="mb-fig" swoosh={false} /></figure>
          <figure className="mb-tile t3 cut"><img src="/brand/where-is-my-mind.webp" alt="" loading="lazy" /></figure>
          <figure className="mb-tile t4 cut"><img src="/brand/camera.webp" alt="" loading="lazy" /></figure>
          <Stunt pose="freeze" ghosts={2} motion="sway" className="mb-free" />
        </div>
      </div>
    </section>
  );
}
