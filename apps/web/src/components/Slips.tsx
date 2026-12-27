import { Link } from "@tanstack/react-router";

import type { Carried } from "../asking.ts";
import { dayAhead } from "../brief.ts";
import { copy } from "../copy.ts";
import { carriedOff } from "../mine.ts";

const WIDE = 13;

/** The few details someone most likely came for, on paper, each a press from the clipboard. */
export function Slips({
  hands,
  now,
  waiting,
  onCopy,
}: {
  readonly hands: ReadonlyArray<Carried>;
  readonly now: number;
  /** Whether an answer is still owed about this very detail, so nobody carries off what may be wrong. */
  readonly waiting: (noteId: string, field: string) => boolean;
  readonly onCopy?: () => void;
}) {
  if (hands.length === 0) return null;
  return (
    // A new row for new slips, or the browser would stay scrolled to the one it was at.
    <ul
      key={hands.map(({ note, detail }) => note.id + detail.field).join()}
      className="slips"
      aria-label="Ready to copy"
    >
      {hands.map(({ note, detail }) => {
        const { field, label, value, day } = detail;
        const shown = day === undefined ? value : dayAhead(day, now).replace(/ (\p{L}{3})\p{L}+/u, " $1");
        return (
          <li key={`${note.id} ${field}`} className="slip">
            <small>{label}</small>
            <strong data-long={shown.length > WIDE || undefined}>{shown}</strong>
            <Link to="/n/$noteId" params={{ noteId: note.id }}>
              {note.title}
            </Link>
            {waiting(note.id, field) ? (
              <Link to="/today" className="slip-act" data-asks>
                Check
              </Link>
            ) : (
              <button
                type="button"
                className="slip-act"
                aria-label={`Copy ${label}, ${value}, from ${note.title}`}
                onClick={() => {
                  copy(value);
                  onCopy?.();
                  carriedOff({ id: note.id, field });
                }}
              >
                Copy
              </button>
            )}
          </li>
        );
      })}
    </ul>
  );
}
