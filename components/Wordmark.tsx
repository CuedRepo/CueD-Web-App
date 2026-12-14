"use client";

import { useEffect, useState } from "react";

/** Words the wordmark types after "cueD". Each starts with D; only the part after it is typed. */
const WORDS = ["Dance", "Discover", "Destination", "Debut", "Dream"];
/** Typing only on wide screens. On phones and tablets the typed word made the header wider than the screen,
 *  so the whole page shifted and resized with every word: there the logo is plain "cueD". Keep in step with
 *  the `.wordmark` rules in globals.css. */
const WIDE = "(min-width: 1024px)";

/**
 * The cueD logo: "cue" + "D" stay put, and the rest of a D-word is typed and erased in a loop
 * (cueDance → cueDiscover → cueDestination …). Screen readers just hear "cueD".
 * With reduced motion, or on screens narrower than 1024px, it shows plain "cueD".
 */
export function Wordmark() {
  const [tail, setTail] = useState("");
  useEffect(() => {
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const wide = window.matchMedia(WIDE);
    let word = 0, len = 0, deleting = false, timer: ReturnType<typeof setTimeout> | undefined;
    const tick = () => {
      const rest = WORDS[word].slice(1);
      if (!deleting) {
        len++;
        setTail(rest.slice(0, len));
        if (len === rest.length) { deleting = true; timer = setTimeout(tick, 1550); return; }
        timer = setTimeout(tick, 95);
      } else {
        len--;
        setTail(rest.slice(0, len));
        if (len === 0) { deleting = false; word = (word + 1) % WORDS.length; timer = setTimeout(tick, 360); return; }
        timer = setTimeout(tick, 65);
      }
    };
    // Start or stop as the window crosses the breakpoint (a tablet turned sideways, a resized window).
    const sync = () => {
      clearTimeout(timer);
      timer = undefined;
      word = 0; len = 0; deleting = false;
      setTail("");
      if (wide.matches) timer = setTimeout(tick, 700);
    };
    sync();
    wide.addEventListener("change", sync);
    return () => { clearTimeout(timer); wide.removeEventListener("change", sync); };
  }, []);
  return (
    <span className="wordmark" aria-label="cueD">
      <span aria-hidden="true">cue<b>D</b><i>{tail}</i><span className="caret" /></span>
    </span>
  );
}
