import { useMemo } from "react";
import type { ReactNode } from "react";

import { aiName, aroundOf } from "../brief.ts";
import { useAi } from "../offer.ts";
import { isPart, notesAt, titleOf } from "../place.ts";
import { useHome } from "../told.ts";
import { Back, useBefore } from "./Back.tsx";
import { NotePane } from "./NotePane.tsx";
import { Sentences } from "./Sentences.tsx";

/** A sheet of the paper the slips are cut from, lying on another. */
export const Sheet = ({ children }: { readonly children: ReactNode }) => (
  <div className="stack">
    <div className="sheet-of" data-theme="white">
      {children}
    </div>
  </div>
);

/** One note on its sheet, and beside it what it has to do with the others: in sentences, as Home has them. */
export function NotePage({ noteId }: { readonly noteId: string }) {
  const ai = useAi();
  const home = useHome(ai);
  const by = aiName(ai?.used?.by ?? []);
  const before = useBefore(by);
  const place = before?.place;
  const { said, falls, used } = useMemo(() => {
    const { naming, every, now } = home;
    const from = place && place.view === undefined ? notesAt(place, naming, every, now).notes : naming.notes;
    const inIt = from.some(({ id }) => id === noteId);
    const label =
      !inIt || !place
        ? "your notes"
        : place.q === undefined
          ? isPart(place) && place.name !== undefined
            ? titleOf(place, by)
            : "your notes"
          : `“${place.q.trim()}”`;
    return {
      ...aroundOf(noteId, home, { notes: inIt ? from : naming.notes, label }),
      used: new Set(naming.notes.flatMap((note) => (note.used > 0 ? [note.id] : []))),
    };
  }, [home, noteId, place, by]);
  const around = (
    <>
      <Sentences said={said} isUsed={(id) => used.has(id)} />
      {falls && (
        <div className="falls">
          <Sentences said={[falls]} />
        </div>
      )}
    </>
  );
  return (
    <section className="reading">
      <aside aria-label="Around this note">
        <Back ai={by} />
        <div className="brief-lines">{around}</div>
      </aside>
      <Sheet>
        <NotePane key={noteId} noteId={noteId} />
        {said.length > 0 && (
          <div className="brief-lines" role="group" aria-label="Around this note">
            {around}
          </div>
        )}
      </Sheet>
    </section>
  );
}
