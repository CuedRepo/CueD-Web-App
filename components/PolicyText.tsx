"use client";

import { useState } from "react";

/** A refund policy shown in two lines, with "Read more" when it's longer than that. */
export function PolicyText({ text, studio }: { text: string; studio?: string }) {
  const [open, setOpen] = useState(false);
  const long = text.length > 110;
  return (
    <div className="policy">
      {studio && <b>{studio} refund policy</b>}
      <p className={open || !long ? undefined : "clamp"}>{text}</p>
      {long && (
        <button type="button" className="linkbtn" onClick={() => setOpen(!open)} aria-expanded={open}>
          {open ? "Show less" : "Read more"}
        </button>
      )}
    </div>
  );
}
