import { escaped, MONTHS } from "./naming.ts";
import type { Detail, Name, Naming, Told } from "./naming.ts";

/** One thing to look for. A number is matched whole, and has to be there. */
export interface Term {
  readonly says: RegExp;
  readonly number: boolean;
}

const LETTER = String.raw`[\p{L}\p{N}]`;
const monthOf = (word: string) =>
  word.length > 2 ? MONTHS.find((month) => month.toLowerCase().startsWith(word)) : undefined;

/** The name that is exactly what was typed. Then it's that name, and nothing like it. */
export const exactName = (asked: string, { names }: Pick<Naming, "names">): Name | undefined =>
  names.find(({ name }) => name.toLowerCase() === asked.trim().toLowerCase());

/** The words typed, wherever they are. "8 April" and "4 pm" are one thing each: not 18 April, nor 4 April and an 8. */
function termsOf(asked: string, { names }: Pick<Naming, "names">): ReadonlyArray<Term> {
  const terms: Array<Term> = [];
  const add = (pattern: string, number: boolean) => {
    terms.push({ says: new RegExp(pattern, "iu"), number });
    return " ";
  };
  let left = asked.trim().toLowerCase();
  if (/\s/.test(left))
    for (const { name } of names
      .filter((one) => one.name.includes(" ") && left.includes(one.name.toLowerCase()))
      .toSorted((a, b) => b.name.length - a.name.length)) {
      if (!left.includes(name.toLowerCase())) continue;
      add(`(?<!${LETTER})${escaped(name).replaceAll(" ", String.raw`\.? `)}`, false);
      left = left.replace(name.toLowerCase(), " ");
    }
  const day = (whole: string, date: string, word: string) => {
    const month = monthOf(word);
    if (month === undefined) return whole;
    const said = String.raw`${month.slice(0, 3)}\p{L}*\.?`;
    const at = Number(date);
    return add(String.raw`(?<!\p{N})0?${at}(?:st|nd|rd|th)?\s+${said}|${said}\s+0?${at}(?!\p{N})`, true);
  };
  left = left
    .replaceAll(
      /(?<![\p{N}.,:])(\d{1,2})(?:st|nd|rd|th)?\s+(\p{L}+)\.?(?!\p{L})/gu,
      (whole, date: string, word: string) => day(whole, date, word),
    )
    .replaceAll(
      /(?<!\p{L})(\p{L}+)\.?\s+(\d{1,2})(?:st|nd|rd|th)?(?![\p{N}.,:])/gu,
      (whole, word: string, date: string) => day(whole, date, word),
    )
    .replaceAll(
      /(?<![\p{N}.,:])(\d{1,2})(?:[:.](\d\d))?\s*([ap])\.?m\.?(?!\p{L})/gu,
      (_, hour: string, minutes: string | undefined, half: string) =>
        add(
          String.raw`(?<![\p{N}:.])${Number(hour)}${
            minutes !== undefined && minutes !== "00" ? `[:.]${minutes}` : "(?:[:.]00)?"
          }\s*${half}\.?m`,
          true,
        ),
    );
  const words = left
    .split(/\s+/)
    .map((word) => word.replaceAll(/^[,;.]+|[,;.]+$/g, ""))
    .filter(Boolean);
  for (const [i, word] of words.entries()) {
    if (!/^\d/.test(word)) {
      add(escaped(word), /\d/.test(word));
      continue;
    }
    // A number still being typed may go on. One with something after it is finished.
    const done = /^\d+$/.test(word) && (word.length === 1 || (word.length === 2 && i < words.length - 1));
    add(String.raw`(?<![\p{N}.,])${escaped(word)}${done ? String.raw`(?!\p{N})` : ""}`, true);
  }
  return terms;
}

const searchable = ({ title, details, text }: Told) =>
  [title, ...details.map(({ label, value }) => `${label}: ${value}`), text].join("\n");

export interface Answer {
  readonly ids: ReadonlyArray<string>;
  /** What to light up in the lines that say it. */
  readonly terms: ReadonlyArray<Term>;
  /** How many more there are with the same words in any order, or inside other words. */
  readonly apart: number;
}

/**
 * The notes that say what was typed. Words typed side by side are looked for side by side, and only when no note has
 * them so, or when asked (`anywhere`), may they be anywhere in it.
 */
export function answerTo(
  asked: string,
  notes: ReadonlyArray<Told>,
  naming: Pick<Naming, "names">,
  anywhere = false,
): Answer {
  const typed = asked.trim();
  const texts = notes.map((note) => ({ id: note.id, text: searchable(note) }));
  const look = (terms: ReadonlyArray<Term>) =>
    texts.flatMap(({ id, text }) => (terms.every(({ says }) => says.test(text)) ? [id] : []));
  const apart = termsOf(typed, { names: [] });
  const every = look(apart);
  if (anywhere) return { ids: every, terms: apart, apart: 0 };
  const near = (ids: ReadonlyArray<string>, terms: ReadonlyArray<Term>): Answer => ({
    ids,
    terms,
    apart: every.length > ids.length ? every.length : 0,
  });
  const name = exactName(typed, naming);
  if (name) {
    const its = new Set(name.ids);
    const ids = notes.flatMap(({ id }) => (its.has(id) ? [id] : []));
    if (ids.length > 0) return near(ids, [{ says: name.says, number: false }]);
  }
  if (/\s/.test(typed)) {
    const starts = /^[\p{L}\p{N}]/u.test(typed) ? `(?<!${LETTER})` : "";
    const phrase = {
      says: new RegExp(starts + escaped(typed).replaceAll(/\s+/g, String.raw`\.?\s+`), "iu"),
      number: false,
    };
    const ids = look([phrase]);
    if (ids.length > 0) return near(ids, [phrase]);
  }
  const terms = termsOf(typed, naming);
  return near(look(terms), terms);
}

export interface Carried {
  readonly note: Told;
  readonly detail: Detail;
}

/** What was carried off before, newest first. */
export interface Copied {
  readonly id: string;
  readonly field: string;
}

const MOST = 3;
const SHORT = 12;
const NAMED = 30;

const dayOf = (now: number) =>
  new Date(now - new Date(now).getTimezoneOffset() * 60_000).toISOString().slice(0, 10);

/** Sent off or decided, so its deadline asks nothing of anyone. */
const settled = (note: Told, { field }: Detail) =>
  field === "deadline" &&
  note.details.some((one) => one.field === "status" && /^(?:submitted|interview|decision)$/i.test(one.value));

/** Every date still ahead, soonest first, whatever the notes call them. */
export const ahead = (notes: ReadonlyArray<Told>, now: number): ReadonlyArray<Carried> =>
  notes
    .filter(({ replaced }) => !replaced)
    .flatMap((note) =>
      note.details.flatMap((detail) =>
        detail.day !== undefined && detail.day >= dayOf(now) && !settled(note, detail)
          ? [{ note, detail }]
          : [],
      ),
    )
    .toSorted((a, b) => (a.detail.day ?? "").localeCompare(b.detail.day ?? ""));

/** The details that answer what was typed: a value that says it before a label that does. */
export function detailsFor(
  { terms }: Pick<Answer, "terms">,
  notes: ReadonlyArray<Told>,
): ReadonlyArray<Carried> {
  const whole = terms.map(({ says, number }) =>
    number || !/^\p{L}/u.test(says.source) || /\p{Lo}/u.test(says.source)
      ? { says, number }
      : { says: new RegExp(String.raw`(?<!\p{L})${says.source}`, "iu"), number },
  );
  const numbers = whole.filter(({ number }) => number);
  const every = notes
    .filter(({ replaced }) => !replaced)
    .flatMap((note) =>
      note.details
        .filter(({ value }) => value !== "")
        .map((detail) => {
          const inValue = whole.filter(({ says }) => says.test(detail.value));
          const inLabel = whole.filter(({ says }) => says.test(detail.label));
          const fits = numbers.every((one) => inValue.includes(one) || inLabel.includes(one));
          return { note, detail, score: fits ? inValue.length * 2 + inLabel.length : 0 };
        }),
    );
  const asked = every.filter(({ score }) => score > 0).toSorted((a, b) => b.score - a.score);
  if (asked.length > 0 || numbers.length > 0) return asked.slice(0, MOST);
  return every
    .filter(
      ({ note, detail }) => detail.value.length < NAMED && whole.every(({ says }) => says.test(note.title)),
    )
    .toSorted((a, b) => Number(/\d/.test(b.detail.value)) - Number(/\d/.test(a.detail.value)))
    .slice(0, MOST);
}

/** Short values worth carrying off: what was before, then what is used and new, one from a note, then the next date. */
export function toHand(
  notes: ReadonlyArray<Told>,
  {
    every,
    copied,
    now,
  }: { readonly every: ReadonlyArray<Told>; readonly copied: ReadonlyArray<Copied>; readonly now: number },
): ReadonlyArray<Carried> {
  const byId = new Map(notes.map((note) => [note.id, note]));
  const mine = copied
    .flatMap(({ id, field }) => {
      const note = byId.get(id);
      const detail = note?.details.find((one) => one.field === field && one.value !== "");
      return note && detail && !note.replaced ? [{ note, detail }] : [];
    })
    .slice(0, 2);
  const has = (note: Told) => mine.some((one) => one.note === note);
  const next = ahead(notes, now).find(({ note }) => !has(note));
  // A label on every other note is a column, not something to carry off.
  const labels = new Map<string, number>();
  for (const { details } of every)
    for (const { field } of details) labels.set(field, (labels.get(field) ?? 0) + 1);
  const common = Math.max(6, every.length * 0.02);
  const best = notes
    .filter((note) => !has(note) && !note.replaced)
    .toSorted((a, b) => b.used - a.used || b.made - a.made)
    .flatMap((note) => {
      const detail = note.details.find(
        ({ field, value, day }) =>
          (labels.get(field) ?? 0) <= common &&
          day === undefined &&
          /\d/.test(value) &&
          !/^(?:19|20)\d\d$/.test(value) &&
          value.length < SHORT,
      );
      return detail ? [{ note, detail }] : [];
    });
  // One slip from a note, unless there are too few notes to go round.
  const others = best.filter(({ note }) => note !== next?.note);
  return [...mine, ...(others.length + mine.length < MOST - 1 ? best : others)]
    .slice(0, next ? MOST - 1 : MOST)
    .concat(next ? [next] : []);
}
