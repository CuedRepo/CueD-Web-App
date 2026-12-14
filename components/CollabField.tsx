"use client";

import { useState } from "react";
import { ArtistPicker, type PickedArtist } from "./ArtistPicker";

/**
 * The workshop form's collab artist: a second choreographer teaching with the main artist (migration 0040). Hidden
 * behind a button until it's wanted; the same directory search and "add a new artist" as the main artist. Saving with
 * none (or after Remove) clears it. The hidden field `collab_choreographer_id` is always sent, so clearing is saved.
 */
export function CollabField({ initial, studioField }: { initial: PickedArtist | null; studioField?: string }) {
  const [open, setOpen] = useState(!!initial);
  if (!open) {
    return (
      <div className="collabadd">
        <input type="hidden" name="collab_choreographer_id" value="" />
        <button type="button" className="btn ghost" onClick={() => setOpen(true)}>+ Add a collab artist</button>
        <small className="fine">Two choreographers teaching together? Add the second one; cards show both names.</small>
      </div>
    );
  }
  return (
    <ArtistPicker name="collab_choreographer_id" initial={initial} studioField={studioField} label="Collab artist (optional)"
      optional idPrefix="collab_" onRemove={() => setOpen(false)} />
  );
}
