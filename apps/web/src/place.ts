import { answerTo } from "./asking.ts";
import type { Answer } from "./asking.ts";
import type { Naming, Told } from "./naming.ts";
import { sharing } from "./naming.ts";

export type Week = "used" | "new";

/** What Home is showing, which is its address: all of the record, or the part that says a name or was asked for. */
export interface Place {
  readonly name?: string | ReadonlyArray<string>;
  readonly week?: Week;
  readonly q?: string;
  /** The words typed may be anywhere in a note, and not only side by side. */
  readonly any?: true;
  readonly view?: "names" | "timeline" | "folders";
}

/** The same as it stands in an address, where anyone may have typed anything. */
interface Typed {
  readonly name?: unknown;
  readonly week?: unknown;
  readonly q?: unknown;
  readonly any?: unknown;
  readonly view?: unknown;
}

const textOf = (value: unknown) =>
  typeof value === "string" ? value : typeof value === "number" ? String(value) : undefined;

/** An address as someone may have typed it. What it doesn't know it leaves out. */
export function placeIn(search: Typed): Place {
  const { name, week, q, any, view } = search;
  const names = [name].flat().flatMap((one) => textOf(one) ?? []);
  const asked = textOf(q);
  return {
    ...(names.length > 0 && { name: names.length === 1 ? names[0] : names }),
    ...((week === "used" || week === "new") && { week }),
    ...(asked !== undefined && asked !== "" && { q: asked }),
    ...(any === true && { any }),
    ...((view === "names" || view === "timeline" || view === "folders") && { view }),
  };
}

export const namesAt = ({ name }: Place): ReadonlyArray<string> => (name === undefined ? [] : [name].flat());

/** With one more name to hold for, whatever else does. */
export const withName = (place: Place, name: string): Place => ({
  ...(place.week && { week: place.week }),
  name: [...namesAt(place), name],
});

/** Whether it's a part of the record with a heading of its own. */
export const isPart = (place: Place) => place.name !== undefined || place.week !== undefined;

const WEEK_MS = 7 * 86_400_000;
export const isNew = ({ made }: Told, now: number) => now - made < WEEK_MS;

/** The notes of a part, before anything is asked of it. */
export function partOf(place: Place, naming: Naming, now: number): ReadonlyArray<Told> {
  const names = namesAt(place);
  const said = names.length > 0 ? new Set(sharing(naming, names)) : undefined;
  return naming.notes.filter(
    (note) =>
      (!said || said.has(note.id)) &&
      (place.week === undefined || (note.used > 0 && (place.week === "used" || isNew(note, now)))),
  );
}

export interface Here {
  readonly notes: ReadonlyArray<Told>;
  readonly answer: Answer | undefined;
}

/** The notes on a page. Only asking all of the record goes through what Home doesn't list. */
export function notesAt(place: Place, naming: Naming, every: ReadonlyArray<Told>, now: number): Here {
  const part = partOf(place, naming, now);
  if (place.q === undefined || place.q.trim() === "") return { notes: part, answer: undefined };
  const pool = isPart(place) ? part : every;
  const answer = answerTo(place.q, pool, naming, place.any);
  const ids = new Set(answer.ids);
  return { notes: pool.filter(({ id }) => ids.has(id)), answer };
}

export const NAMES_TITLE = "What keeps coming up";
/** What a page is called, in its heading and on the way back to it. */
export function titleOf(place: Place, ai: string): string {
  const names = namesAt(place);
  if (place.view === "names") return NAMES_TITLE;
  if (place.view === "timeline") return "Timeline";
  if (place.view === "folders") return "Folders";
  if (names.length > 0) return names.join(" and ");
  if (place.week === "new") return "New this week";
  return place.week === "used" ? `What ${ai} used` : "Home";
}
