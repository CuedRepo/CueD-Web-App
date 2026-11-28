"use client";

import { useEffect, useState } from "react";

/** Words the wordmark types after "cueD". Each starts with D; only the part after it is typed. */
const WORDS = ["Dance", "Discover", "Destination", "Debut", "Dream"];

/**
 * The cueD logo: "cue" + "D" stay put, and the rest of a D-word is typed and erased in a loop
 * (cueDance → cueDiscover → cueDestination …). Screen readers just hear "cueD".
 * With reduced motion it shows plain "cueD".
 */
export function Wordmark() {
  const [tail, setTail] = useState("");
  useEffect(() => {
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    let word = 0, len = 0, deleting = false, timer: ReturnType<typeof setTimeout>;
    const tick = () => {
      const rest = WORDS[word].slice(1);
      if (!deleting) {
        len++;
        setTail(rest.slice(0, len));
        if (len === rest.length) { deleting = true; timer = setTimeout(tick, 1800); return; }
        timer = setTimeout(tick, 90);
      } else {
        len--;
        setTail(rest.slice(0, len));
        if (len === 0) { deleting = false; word = (word + 1) % WORDS.length; timer = setTimeout(tick, 450); return; }
        timer = setTimeout(tick, 45);
      }
    };
    timer = setTimeout(tick, 700);
    return () => clearTimeout(timer);
  }, []);
  return (
    <span className="wordmark" aria-label="cueD">
      <span aria-hidden="true">cue<b>D</b><i>{tail}</i><span className="caret" /></span>
    </span>
  );
}
