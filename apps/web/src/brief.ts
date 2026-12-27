import { ahead } from "./asking.ts";
import type { Carried } from "./asking.ts";
import { plainly } from "./names.ts";
import { leading, near, together } from "./naming.ts";
import type { Naming, Told } from "./naming.ts";
import { isPart, namesAt, titleOf, withName } from "./place.ts";
import type { Place } from "./place.ts";

const AIS = new Map([
  ["claude.ai", "Claude"],
  ["chatgpt.com", "ChatGPT"],
]);
/** One AI goes by its name. An app names itself, so one Kipi doesn't know, or several, is only "your AI". */
export const aiName = (by: ReadonlyArray<string>): string =>
  (by.length === 1 && AIS.get(by[0] ?? "")) || "Your AI";

/** Words that lead somewhere: to a note, or to a page of Home. */
export type Phrase =
  | { readonly text: string; readonly note: string; readonly step?: "newer" | "older" }
  | { readonly text: string; readonly place: Place; readonly count?: number; readonly soft?: true };
export type Sentence = ReadonlyArray<string | Phrase>;

/** "a", "a and b", "a, b and c". */
const listed = (parts: ReadonlyArray<string | Phrase>): Sentence =>
  parts.flatMap((part, i) => (i === 0 ? [part] : [i === parts.length - 1 ? " and " : ", ", part]));

const LONG = 60;
/** A title that fits in a sentence. What was cut is read in full a press away. */
function short(title: string): string {
  if (title.length <= LONG) return title;
  const cut = title.slice(0, LONG);
  return `${cut.slice(0, Math.max(cut.lastIndexOf(" "), LONG / 2)).replace(/[\s,:;.]+$/, "")}…`;
}
const one = ({ id, title }: Told): Phrase => ({ text: short(title), note: id });
const count = (n: number, word: string) => `${n.toLocaleString("en")} ${word}${n === 1 ? "" : "s"}`;

const DAY_MS = 86_400_000;
const WEEKDAY = new Intl.DateTimeFormat("en-GB", { weekday: "long" });
const DAY = new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "short" });
const DAY_AND_YEAR = new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "short", year: "numeric" });

const midnight = (at: number) => new Date(at).setHours(0, 0, 0, 0);
export const daysAgo = (made: number, now: number) =>
  Math.max(0, Math.round((midnight(now) - midnight(made)) / DAY_MS));

/** The day a note was kept, as people say it. */
export function whenOf(made: number, now: number): string {
  const days = daysAgo(made, now);
  if (days === 0) return "Today";
  if (days === 1) return "Yesterday";
  if (days < 7) return WEEKDAY.format(made);
  const thisYear = new Date(made).getFullYear() === new Date(now).getFullYear();
  return (thisYear ? DAY : DAY_AND_YEAR).format(made);
}

const YEAR = 330;
/** A day to come. The year goes without saying while there's less than one to go. */
export const dayAhead = (day: string, now: number) =>
  (Date.parse(day) - now) / DAY_MS < YEAR ? plainly(day).replace(/ \d{4}$/, "") : plainly(day);

/** "leaves 3 April", by the label the note already has. */
const coming = ({ detail: { label, day = "" } }: Carried, now: number) =>
  `${label === "Date" ? "" : `${/^\p{Lu}\p{Ll}/u.test(label) ? label.charAt(0).toLowerCase() + label.slice(1) : label} `}${dayAhead(day, now)}`;

interface Asking {
  readonly naming: Naming;
  readonly now: number;
  /** How many things a note still lacks, for one that lists what it needs. */
  readonly missing: (noteId: string) => number;
}

function next(notes: ReadonlyArray<Told>, { now, missing }: Asking): Sentence | undefined {
  const [first] = ahead(notes, now);
  if (!first) return undefined;
  const left = missing(first.note.id);
  const lacks = left > 0 ? `, with ${left} ${left === 1 ? "thing" : "things"} still missing.` : ".";
  return ["Next is ", one(first.note), `, ${coming(first, now)}${lacks}`];
}

const latest = ([newest]: ReadonlyArray<Told>): Sentence | undefined =>
  newest && ["The latest is ", one(newest), "."];

const FEW = 3;
/**
 * The record said back: what is next, and the names it keeps coming back to. One rule for every record, filled from
 * the notes themselves, so it says nothing they don't, at once and offline.
 */
export function briefOf(asking: Asking, hidden: number): ReadonlyArray<Sentence> {
  const { naming } = asking;
  const top = leading(naming);
  const soon = next(naming.notes, asking);
  const names: Sentence =
    top.length > 0
      ? [
          "Your notes keep coming back to ",
          ...listed(top.map(({ name, ids }) => ({ text: name, place: { name }, count: ids.length }))),
          ".",
          ...(naming.names.length > FEW || hidden > 0
            ? [
                " ",
                {
                  text: `Browse ${count(naming.names.length, "name")}`,
                  place: { view: "names" },
                  soft: true,
                } as const,
                ".",
              ]
            : []),
        ]
      : hidden > 0
        ? [{ text: `See the ${count(hidden, "name")} you hid`, place: { view: "names" } }, "."]
        : ["A name that keeps turning up gets a page of its own here."];
  return [soon ?? (top.length === 0 ? latest(naming.notes) : undefined), names].filter(
    (sentence) => sentence !== undefined,
  );
}

/** What the notes of one page say between them. */
export function partSaid(
  place: Place,
  notes: ReadonlyArray<Told>,
  ai: string,
  asking: Asking,
): ReadonlyArray<Sentence> {
  const names = namesAt(place);
  if (notes.length === 0)
    return names.length > 1
      ? [
          ["No note mentions both any more."],
          ["Look under ", ...listed(names.map((name) => ({ text: name, place: { name } }))), "."],
        ]
      : [["Nothing here now."]];
  const others =
    names.length > 0
      ? together(
          asking.naming,
          names,
          notes.map(({ id }) => id),
        )
      : [];
  const used = notes.filter((note) => note.used > 0);
  const worked: Sentence | undefined =
    used.length === 0 || place.week !== undefined
      ? undefined
      : used.length === notes.length
        ? [
            `${ai} used ${notes.length === 1 ? "it" : notes.length === 2 ? "both" : `all ${notes.length}`} this week.`,
          ]
        : [
            `${ai} used `,
            { text: `${used.length} of these`, place: { ...place, week: "used" } },
            " this week.",
          ];
  return [
    next(notes, asking) ?? latest(notes),
    others.length > 0
      ? [
          `${names.length > 1 ? "They come" : "It comes"} up with `,
          ...listed(
            others.map(({ name, count: times }) => ({
              text: name,
              place: withName(place, name),
              count: times,
            })),
          ),
          ".",
        ]
      : undefined,
    worked,
  ].filter((sentence) => sentence !== undefined);
}

/** The same while something is being typed: how much says it, and what comes up with it. */
export function answerSaid(
  place: Place,
  notes: ReadonlyArray<Told>,
  ai: string,
  asking: Asking,
): ReadonlyArray<Sentence> {
  const asked = `“${(place.q ?? "").trim()}”`;
  const where = isPart(place) ? ` in ${titleOf(place, ai)}` : "";
  if (notes.length === 0) return [[`Nothing mentions ${asked}${where || " yet"}.`]];
  const says = place.any
    ? `${notes.length === 1 ? "has" : "have"} the words`
    : `mention${notes.length === 1 ? "s" : ""}`;
  const others =
    notes.length > 1
      ? together(
          asking.naming,
          [(place.q ?? "").trim(), ...namesAt(place)],
          notes.map(({ id }) => id),
        )
      : [];
  return [
    [`${count(notes.length, "note")} ${says} ${asked}${where}.`],
    next(notes, asking),
    others.length > 0
      ? ([
          "It comes up with ",
          ...listed(others.map(({ name, count: times }) => ({ text: name, place: { name }, count: times }))),
          ".",
        ] satisfies Sentence)
      : undefined,
  ].filter((sentence) => sentence !== undefined);
}

const step = (note: Told, by: "newer" | "older"): Phrase => ({
  text: short(note.title),
  note: note.id,
  step: by,
});

const MANY = 8;
const CLOSE = 2;
/** Around one note: the names in it, the notes most like it, and where it falls among those it was opened from. */
export function aroundOf(
  id: string,
  { naming, now }: Pick<Asking, "naming" | "now">,
  list: { readonly notes: ReadonlyArray<Told>; readonly label: string },
): { readonly said: ReadonlyArray<Sentence>; readonly falls: Sentence | undefined } {
  const byId = new Map(naming.notes.map((note) => [note.id, note]));
  const titles = Map.groupBy(naming.notes, ({ title }) => title);
  // Two notes of one name are told apart by their days.
  const told = (note: Told): Sentence =>
    (titles.get(note.title)?.length ?? 0) > 1 ? [one(note), `, ${whenOf(note.made, now)}`] : [one(note)];
  const at = list.notes.findIndex((note) => note.id === id);
  const newer = at > 0 ? list.notes[at - 1] : undefined;
  const older = at === -1 ? undefined : list.notes[at + 1];
  const close = near(naming, id)
    .filter((other) => other !== newer?.id && other !== older?.id)
    .slice(0, CLOSE)
    .flatMap((other) => byId.get(other) ?? []);
  const names = naming.on.get(id) ?? [];
  const said: Array<Sentence> = [];
  if (names.length > 0)
    said.push([
      "It mentions ",
      ...listed(
        names.slice(0, MANY).map(({ name, ids }) => ({ text: name, place: { name }, count: ids.length })),
      ),
      ".",
    ]);
  if (close.length > 0)
    said.push([
      close.length === 1 ? "A related note is " : "Related notes are ",
      ...close.flatMap((note, i) => (i === 0 ? told(note) : [" and ", ...told(note)])),
      ".",
    ]);
  else if (names.length === 0 && byId.has(id)) said.push(["Nothing else mentions this yet."]);
  const falls: Sentence | undefined =
    newer && older
      ? [`In ${list.label}, between `, step(older, "older"), " and ", step(newer, "newer"), "."]
      : older
        ? [`The newest in ${list.label}, after `, step(older, "older"), "."]
        : newer
          ? [`The first in ${list.label}, before `, step(newer, "newer"), "."]
          : undefined;
  return { said, falls };
}
