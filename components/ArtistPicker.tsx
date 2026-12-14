"use client";

import { useCallback, useEffect, useId, useRef, useState } from "react";
import { gradient, initials } from "@/lib/styles";

/** An artist as GET /api/v1/artists returns them. */
export type PickedArtist = { id: string; code: string; name: string; instagram: string | null; photo_url: string | null; status?: string };

type Mode = "search" | "add" | "similar";
type ApiError = { error?: { code?: string; message?: string }; matches?: PickedArtist[] };

function Avatar({ a }: { a: Pick<PickedArtist, "name" | "photo_url"> }) {
  return a.photo_url
    // eslint-disable-next-line @next/next/no-img-element
    ? <img className="apick-av" src={a.photo_url} alt="" width={36} height={36} loading="lazy" />
    : <span className="apick-av" style={{ background: gradient(a.name) }} aria-hidden="true">{initials(a.name)}</span>;
}

function ArtistLine({ a }: { a: PickedArtist }) {
  return (
    <span className="apick-who">
      <b>{a.name}</b>
      <small>{a.instagram ? `@${a.instagram} · ` : ""}<span className="apick-code">{a.code}</span>{a.status === "listed" ? " · Not on cueD yet" : ""}</small>
    </span>
  );
}

/**
 * The workshop form's artist field: search the shared directory by name, @handle or cueD ID and pick one, or add a new
 * artist (with the duplicate guard). Keeps the chosen artist's id in a hidden field called `name`.
 * Combobox pattern: arrow keys move through the list, Enter picks, Escape closes; changes are announced.
 * `studioField` is the id of the admin's studio picker, so an artist the admin adds is credited to that studio.
 * `optional` (the collab artist): saving without one is fine, and a picked artist can be removed (`onRemove`).
 * `idPrefix` keeps element ids unique when the form has two pickers (the main artist keeps the plain ids).
 */
export function ArtistPicker({ name, initial, initialQuery, studioField, label = "Artist", optional = false, idPrefix = "", onRemove }: {
  name: string; initial: PickedArtist | null; initialQuery?: string; studioField?: string;
  label?: string; optional?: boolean; idPrefix?: string; onRemove?: () => void;
}) {
  const uid = useId();
  const listId = `${uid}-list`;
  const [picked, setPicked] = useState<PickedArtist | null>(initial);
  const [q, setQ] = useState(initial ? "" : initialQuery ?? "");
  const [open, setOpen] = useState(false);
  const [results, setResults] = useState<PickedArtist[]>([]);
  const [loading, setLoading] = useState(false);
  const [active, setActive] = useState(-1);
  const [mode, setMode] = useState<Mode>("search");
  const [msg, setMsg] = useState("");
  const [err, setErr] = useState("");
  const [busy, setBusy] = useState(false);
  const [matches, setMatches] = useState<PickedArtist[]>([]);
  const [draft, setDraft] = useState({ name: "", instagram: "", phone: "", email: "" });
  const box = useRef<HTMLDivElement>(null);
  const input = useRef<HTMLInputElement>(null);
  const hidden = useRef<HTMLInputElement>(null);

  // Search as they type (short pause first; an older request never overwrites a newer one).
  useEffect(() => {
    if (!open || mode !== "search") return;
    const ctl = new AbortController();
    const t = setTimeout(async () => {
      setLoading(true);
      try {
        const res = await fetch(`/api/v1/artists?q=${encodeURIComponent(q.trim())}`, { signal: ctl.signal });
        const data = (await res.json().catch(() => ({}))) as { data?: PickedArtist[] } & ApiError;
        if (!res.ok) throw new Error(data.error?.message ?? "Search isn't working right now.");
        setResults(data.data ?? []);
        setErr("");
      } catch (e) {
        if ((e as Error).name !== "AbortError") { setResults([]); setErr((e as Error).message); }
      } finally {
        if (!ctl.signal.aborted) setLoading(false);
      }
    }, 200);
    return () => { clearTimeout(t); ctl.abort(); };
  }, [q, open, mode]);

  // The workshop can't be saved without an artist: stop the submit here and say so.
  useEffect(() => {
    const form = hidden.current?.form;
    if (!form || optional) return;
    const check = (e: SubmitEvent) => {
      if (hidden.current?.value) return;
      e.preventDefault();
      setErr("Pick the artist, or add them as a new artist.");
      input.current?.focus();
    };
    form.addEventListener("submit", check);
    return () => form.removeEventListener("submit", check);
  }, [optional]);

  // Close the list when focus or a tap goes elsewhere.
  useEffect(() => {
    const away = (e: Event) => { if (box.current && !box.current.contains(e.target as Node)) setOpen(false); };
    document.addEventListener("pointerdown", away);
    return () => document.removeEventListener("pointerdown", away);
  }, []);

  const choose = useCallback((a: PickedArtist, note = "") => {
    setPicked(a);
    setOpen(false);
    setMode("search");
    setMatches([]);
    setErr("");
    setMsg(note || `${a.name} picked.`);
  }, []);

  function startAdd() {
    const t = q.trim();
    const looksLikeHandle = t.startsWith("@") || /instagram\.com\//i.test(t);
    setDraft({ name: looksLikeHandle ? "" : t, instagram: looksLikeHandle ? t : "", phone: "", email: "" });
    setMode("add");
    setOpen(false);
    setErr("");
    setMsg("");
  }

  async function add(force = false) {
    setBusy(true);
    setErr("");
    try {
      const studio_id = studioField ? (document.getElementById(studioField) as HTMLSelectElement | null)?.value || undefined : undefined;
      const res = await fetch("/api/v1/studio/artists", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ ...draft, force, studio_id }),
      });
      const data = (await res.json().catch(() => ({}))) as { data?: PickedArtist; existing?: boolean; message?: string } & ApiError;
      if (res.status === 409 && data.error?.code === "similar_name") {
        setMatches(data.matches ?? []);
        setMode("similar");
        return;
      }
      if (!res.ok || !data.data) throw new Error(data.error?.message ?? "Couldn't add the artist. Try again.");
      choose(data.data, data.existing ? data.message ?? "Already on cueD, we picked them for you." : `Added ${data.data.name}. Their cueD ID is ${data.data.code}.`);
    } catch (e) {
      setErr((e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  // Options: the results, then "+ Add a new artist".
  const options = [...results, null];
  function onKey(e: React.KeyboardEvent<HTMLInputElement>) {
    if (e.key === "ArrowDown" || e.key === "ArrowUp") {
      e.preventDefault();
      if (!open) { setOpen(true); return; }
      const n = options.length;
      setActive((i) => (e.key === "ArrowDown" ? (i + 1) % n : (i - 1 + n) % n));
    } else if (e.key === "Enter") {
      e.preventDefault(); // never submit the workshop from the search box
      if (!open) { setOpen(true); return; }
      const o = options[active];
      if (o) choose(o);
      else if (active === options.length - 1) startAdd();
    } else if (e.key === "Escape") {
      setOpen(false);
    }
  }
  // Enter inside the add form adds the artist instead of submitting the workshop.
  const addOnEnter = (e: React.KeyboardEvent<HTMLInputElement>) => { if (e.key === "Enter") { e.preventDefault(); if (!busy) add(); } };
  const set = (k: keyof typeof draft) => (e: React.ChangeEvent<HTMLInputElement>) => setDraft({ ...draft, [k]: e.target.value });

  return (
    <div className="apick" ref={box}>
      <input ref={hidden} type="hidden" name={name} value={picked?.id ?? ""} />
      <span className="apick-label" id={`${uid}-label`}>{label}</span>
      {picked ? (
        <div className="apick-sel">
          <Avatar a={picked} />
          <ArtistLine a={picked} />
          <button type="button" className="btn ghost" onClick={() => { setPicked(null); setQ(""); setMsg(""); setOpen(true); setTimeout(() => input.current?.focus(), 0); }}
            aria-label={`Change ${label.toLowerCase()} (now ${picked.name})`}>Change</button>
          {optional && <button type="button" className="btn ghost" onClick={() => { setPicked(null); setQ(""); setMsg(""); onRemove?.(); }}
            aria-label={`Remove ${picked.name}`}>Remove</button>}
        </div>
      ) : mode === "search" ? (
        <div className="apick-search">
          <input
            ref={input} id={`${idPrefix}artist_search`} type="text" role="combobox" autoComplete="off" autoCapitalize="none" autoCorrect="off" spellCheck={false}
            aria-labelledby={`${uid}-label`} aria-autocomplete="list" aria-expanded={open} aria-controls={listId}
            aria-activedescendant={open && active >= 0 ? `${uid}-opt-${active}` : undefined}
            placeholder="Search name, @handle or cueD ID" value={q} maxLength={80}
            onChange={(e) => { setQ(e.target.value); setOpen(true); setActive(-1); }}
            onFocus={() => setOpen(true)} onKeyDown={onKey}
          />
          {open && (
            <ul className="apick-list" id={listId} role="listbox" aria-labelledby={`${uid}-label`} aria-busy={loading}>
              {results.map((a, i) => (
                <li key={a.id} id={`${uid}-opt-${i}`} role="option" aria-selected={active === i} className={active === i ? "on" : undefined}
                  onPointerDown={(e) => e.preventDefault()} onClick={() => choose(a)} onPointerEnter={() => setActive(i)}>
                  <Avatar a={a} /><ArtistLine a={a} />
                </li>
              ))}
              {!loading && results.length === 0 && q.trim() && <li className="apick-none" role="option" aria-selected={false} aria-disabled="true">No artist matches &ldquo;{q.trim()}&rdquo;.</li>}
              {loading && results.length === 0 && <li className="apick-none" role="option" aria-selected={false} aria-disabled="true">Searching…</li>}
              <li id={`${uid}-opt-${results.length}`} role="option" aria-selected={active === results.length}
                className={`apick-add${active === results.length ? " on" : ""}`}
                onPointerDown={(e) => e.preventDefault()} onClick={startAdd} onPointerEnter={() => setActive(results.length)}>
                + Add a new artist
              </li>
            </ul>
          )}
        </div>
      ) : mode === "add" ? (
        <div className="apick-new" role="group" aria-label="Add a new artist">
          <p className="fine">New to cueD? Add them once and every studio can pick them. Needs their Instagram or phone.</p>
          <label className="field">Name<input id={`${idPrefix}new_artist_name`} value={draft.name} onChange={set("name")} onKeyDown={addOnEnter} maxLength={80} autoFocus /></label>
          <label className="field">Instagram<input id={`${idPrefix}new_artist_instagram`} value={draft.instagram} onChange={set("instagram")} onKeyDown={addOnEnter} placeholder="@artist" autoCapitalize="none" autoCorrect="off" spellCheck={false} maxLength={120} /></label>
          <label className="field">Phone<input id={`${idPrefix}new_artist_phone`} type="tel" inputMode="tel" value={draft.phone} onChange={set("phone")} onKeyDown={addOnEnter} placeholder="98765 43210" maxLength={20} /></label>
          <label className="field">Email (optional)<input id={`${idPrefix}new_artist_email`} type="email" value={draft.email} onChange={set("email")} onKeyDown={addOnEnter} autoCapitalize="none" maxLength={200} /></label>
          <p className="fine">Add their email so we can send them their cueD ID.</p>
          <div className="row">
            <button type="button" className="btn" onClick={() => add()} disabled={busy}>{busy ? "Adding…" : "Add artist"}</button>
            <button type="button" className="btn ghost" onClick={() => { setMode("search"); setErr(""); }}>Back to search</button>
          </div>
        </div>
      ) : (
        <div className="apick-new" role="group" aria-label="Is this them?">
          <p><b>Is this them?</b> {matches.length > 1 ? "These artists are" : "This artist is"} already on cueD.</p>
          {matches.map((a) => (
            <div key={a.id} className="apick-sel">
              <Avatar a={a} /><ArtistLine a={a} />
              <button type="button" className="btn" onClick={() => choose(a, `${a.name} picked.`)}>Yes, pick them</button>
            </div>
          ))}
          <div className="row">
            <button type="button" className="btn ghost" onClick={() => add(true)} disabled={busy}>{busy ? "Adding…" : "No, add new"}</button>
            <button type="button" className="btn ghost" onClick={() => setMode("add")}>Back</button>
          </div>
        </div>
      )}
      <p className="ok apick-msg" role="status" aria-live="polite">{msg}</p>
      {err && <p className="err" role="alert">{err}</p>}
    </div>
  );
}
