import type { Item } from "@kipi/core";
import { Link, useLocation } from "@tanstack/react-router";
import { useEffect, useRef, useState } from "react";

import type { Term } from "../asking.ts";
import { whenOf } from "../brief.ts";
import { lineOf } from "../lines.ts";
import type { Told } from "../naming.ts";
import { titleLeft, titleTransition } from "./Rows.tsx";

const SHOWN = 60;
const MORE = 100;
/** How far down each list was opened, so coming back to it finds the line someone left from. */
const opened = new Map<string, number>();
/** The note someone last opened from a list. */
let left: string | undefined;

function Line({
  note,
  item,
  day,
  again,
  terms,
  aside,
  carries,
}: {
  readonly note: Told;
  readonly item: Item | undefined;
  readonly day: string;
  /** The line above is of the same day. */
  readonly again: boolean;
  readonly terms: ReadonlyArray<Pick<Term, "says">>;
  /** Another name is being pointed at, and this doesn't say it. */
  readonly aside: boolean;
  readonly carries: boolean;
}) {
  const goingTo = useLocation({ select: ({ pathname }) => pathname === `/n/${note.id}` });
  const wrong = item?.mark === "wrong" || item?.mark === "conflict";
  return (
    <li data-aside={aside || undefined}>
      <Link
        to="/n/$noteId"
        params={{ noteId: note.id }}
        data-line
        data-used={note.used > 0 || undefined}
        onClick={() => {
          left = note.id;
        }}
      >
        <small data-again={again || undefined}>{day}</small>
        <span className="entry">
          {/* Only the title that travels: Chrome takes five seconds to snapshot a thousand named rows. */}
          <b style={goingTo || carries ? titleTransition(note.id) : undefined}>
            {note.used > 0 && <span className="sr-only">Used by your AI: </span>}
            {note.title}
          </b>{" "}
          {note.replaced && <em>Replaced. </em>}
          {wrong && <em className="warn">{item.aside || "Looks wrong"}. </em>}
          {lineOf(note, terms).map(({ text, hit }, i) => (hit ? <mark key={i}>{text}</mark> : text))}
        </span>
      </Link>
    </li>
  );
}

/** Notes by the day they were kept, the newest first, each running on from its title into what it says. */
export function Ledger({
  notes,
  items,
  terms,
  now,
  list,
  only,
}: {
  readonly notes: ReadonlyArray<Told>;
  readonly items: ReadonlyMap<string, Item>;
  readonly terms: ReadonlyArray<Pick<Term, "says">>;
  readonly now: number;
  /** Which list it is, to open it again as it was. */
  readonly list: string;
  /** The notes of the name being pointed at. */
  readonly only: ReadonlySet<string> | undefined;
}) {
  const [grown, setGrown] = useState({ list, shown: opened.get(list) ?? SHOWN });
  const shown = grown.list === list ? grown.shown : (opened.get(list) ?? SHOWN);
  const [cameFrom] = useState(titleLeft);
  const rows = useRef<HTMLOListElement>(null);
  useEffect(() => {
    // Back from a note, the keys go on from its line, unless something else was pressed.
    const at = document.activeElement;
    if (left !== undefined && (at === null || at === document.body))
      rows.current?.querySelector<HTMLElement>(`a[href="/n/${left}"]`)?.focus({ preventScroll: true });
    left = undefined;
  }, []);
  const rest = notes.length - shown;
  const days = notes.slice(0, shown).map(({ made }) => whenOf(made, now));
  return (
    <>
      <ol ref={rows} className="ledger">
        {notes.slice(0, shown).map((note, i) => (
          <Line
            key={note.id}
            note={note}
            item={items.get(note.id)}
            day={days[i] ?? ""}
            again={i > 0 && days[i - 1] === days[i]}
            terms={terms}
            aside={only !== undefined && !only.has(note.id)}
            carries={cameFrom === titleTransition(note.id).viewTransitionName}
          />
        ))}
      </ol>
      {rest > 0 && (
        <button
          type="button"
          className="ghost older"
          onClick={() => {
            const next = shown + MORE;
            opened.set(list, next);
            setGrown({ list, shown: next });
            const first = notes[shown];
            requestAnimationFrame(() =>
              rows.current
                ?.querySelector<HTMLElement>(`a[href="/n/${first?.id}"]`)
                ?.focus({ preventScroll: true }),
            );
          }}
        >
          {rest.toLocaleString("en")} older
        </button>
      )}
    </>
  );
}
