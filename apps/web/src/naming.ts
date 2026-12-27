// The names a record keeps coming back to, found on this device from the notes' own words. No kind of note is looked
// at, and nobody keeps a list: what turns up in two notes or more is a name, and goes when they do.

export interface Detail {
  readonly field: string;
  readonly label: string;
  /** As the page says it. */
  readonly value: string;
  /** The day it is, when it's a whole date. */
  readonly day?: string;
  /** Free words, which can hold a name. A choice from a list, a number or an address can't. */
  readonly words: boolean;
}

/** A note as this file reads it. */
export interface Told {
  readonly id: string;
  readonly title: string;
  readonly details: ReadonlyArray<Detail>;
  readonly text: string;
  readonly made: number;
  /** How many times an AI used it in the last week. */
  readonly used: number;
  /** One that another note took the place of. */
  readonly replaced: boolean;
}

export interface Name {
  readonly name: string;
  readonly ids: ReadonlyArray<string>;
  /** Where a text says it. */
  readonly says: RegExp;
}

export interface Naming {
  readonly notes: ReadonlyArray<Told>;
  readonly names: ReadonlyArray<Name>;
  readonly on: ReadonlyMap<string, ReadonlyArray<Name>>;
  readonly by: ReadonlyMap<string, Name>;
}

export const MONTHS =
  "January February March April May June July August September October November December".split(" ");

/** Everyday English, which begins a sentence with a capital as a name does. */
const EVERYDAY = new Set(
  `${MONTHS.join(" ")} monday tuesday wednesday thursday friday saturday sunday jan feb mar apr jun jul aug sep sept oct nov dec
a about above across actually add added after again against ago agree agreed all almost alone along already also always am among an and another any anybody anyone anything anyway are around as ask asked asks at away
back bad be became because become been before began begin behind being below best better between big bit both bring brought but by call called calls came can cannot carry change changed check checked clean clear close closed cold come comes coming could
day days deal decide decided did different do does doing done down draft drop dropped due during each early easy either else empty end ends enough even evening ever every everybody everyone everything exactly
far fast feel felt few fifth fill final finally find fine finish finished first five fix fixed follow for form found four fourth free from front full further gave general get gets getting give given gives go goes going gone good got great
had half hand hands happen happened hard has have having he help her here hers high him his hold home hope hot hour hours how however i idea if important in include included inside instead into is it item its itself just
keep keeps kept kind knew know known knows large last late later least leave leaves left less let life like likely list little long longer look looked looking looks lose lost lot low made main make makes making many may maybe me mean means might mind mine minute minutes miss missing moment money month months more morning most move moved much must my myself
name named names near nearly need needed needs never new next nice night nine no nobody none nor not note noted notes nothing now number numbers of off often old on once one only onto open opened or order ordered other others our out outside over own
page part parts past pay paid people per perhaps person phone pick picked place plan please point possible price probably put quick quite ran rather read ready real really received remember reply rest result results right round run running
said same sat save saw say says second see seem seems seen send sends sent set seven several she short should show showed shown side since six slow small so some somebody someone something soon sorry stand start started starts stay stays still stop stopped such sure
take taken takes talk talked tell ten than thank that the their them then there these they thing things think third this those though thought thousand three through time times to today together told tomorrow tonight too took top toward tried true try turn turned twice two
under until up update updated upon us use used useful uses using usually very wait waiting walk want wanted wants was way we week weeks well went were what whatever when where whether which while who whole whom whose why will wish with within without won word words work worked working works would write writing wrote year years yes yesterday yet you young your`
    .toLowerCase()
    .split(/\s+/),
);
const everyday = (word: string) => EVERYDAY.has(word.toLowerCase());
/** "November 2026" is a day in the calendar, however often it is said. */
const isPlain = (word: string) => everyday(word) || /^\d+$/.test(word);
/** Everyday words that begin a name as readily as a sentence: New York, Old Street. */
const PART = new Set("new old great little long high good big red black white green".split(" "));
const opensName = (word: string | undefined) => word !== undefined && PART.has(word.toLowerCase());

/** Scripts with no capitals, such as Bengali and Japanese, where a capital can't give a name away. */
const CASELESS = /\p{Lo}/u;
const HIRAGANA = /^\p{sc=Hiragana}+$/u;
const DENSE = /[\p{sc=Han}\p{sc=Katakana}]{2}/u;
const segmenter = new Intl.Segmenter(undefined, { granularity: "word" });

interface Word {
  readonly text: string;
  readonly from: number;
  readonly to: number;
  /** Nothing but a space before it. */
  readonly joined: boolean;
  readonly begins: boolean;
  readonly capital: boolean;
}

/** "Dr. Okafor", "St. Louis", "J. Smit": a short word with no vowel, or one letter, hasn't ended the sentence. */
const shortened = (word: string) =>
  /^\p{Lu}$/u.test(word) || (word.length < 5 && /^\p{Lu}[^aeiouy]+$/u.test(word)) || word === "Prof";

function wordsIn(line: string): Array<Word> {
  // Addresses and reference numbers are nobody's name.
  const text = line.replaceAll(/\S+@\S+|\S+\.\p{L}{2,}\S*|\S*\d\S*-\S*|\S*-\S*\d\S*/gu, (m) =>
    "·".repeat(m.length),
  );
  const words: Array<Word> = [];
  const add = (word: string, from: number) => {
    const last = words.at(-1);
    let gap = last ? text.slice(last.to, from) : "\n";
    if (last && gap === ". " && /^\p{Lu}/u.test(word) && shortened(last.text)) gap = " ";
    const to = from + word.length;
    words.push({
      text: word,
      from,
      to,
      joined: gap === " " || (gap === "" && CASELESS.test(word)),
      begins: !last || /[.!?:\n。！？।]/.test(gap) || /^["“”(]/.test(gap.trim()),
      capital: /^\p{Lu}/u.test(word) && (word.length > 1 || text[to] === "."),
    });
  };
  if (CASELESS.test(text)) {
    for (const { segment, index, isWordLike } of segmenter.segment(text)) if (isWordLike) add(segment, index);
  } else
    for (const match of text.matchAll(/[\p{L}\p{N}\p{M}]+(?:(?<=s)['’](?= \p{Lu}))?/gu))
      add(match[0], match.index);
  return words;
}

const stem = (word: string) => {
  const low = word.toLowerCase();
  return low.length > 4 && low.endsWith("s") && !low.endsWith("ss") ? low.slice(0, -1) : low;
};

type Spot = readonly [line: number, from: number, to: number];
/** How sure one place is that it's a name. A sentence's own capital proves nothing. */
const SURE = 2;
const PERHAPS = 1;
const LEFTOVER = 0;

interface Read {
  readonly names: ReadonlyMap<string, number>;
  /** Every run of capitals, whole and in part. */
  readonly runs: ReadonlySet<string>;
  readonly subjects: ReadonlyMap<string, { readonly titled: boolean; readonly at: ReadonlyArray<Spot> }>;
  readonly plain: ReadonlySet<string>;
  readonly lines: ReadonlyArray<ReadonlyArray<Word>>;
}

const RUN = 5;

function readLine(words: ReadonlyArray<Word>, say: (name: string, sure: number) => void, runs: Set<string>) {
  const numbered = (at: number) => /^\d+\p{L}?$/u.test(words[at]?.text ?? "");
  const starts = (at: number) => {
    const word = words[at];
    const next = words[at + 1];
    const before = words[at - 1];
    return (
      word !== undefined &&
      (word.capital || (numbered(at) && next?.capital === true && next.joined)) &&
      !(word.joined && before && (before.capital || numbered(at - 1)))
    );
  };
  for (let i = 0; i < words.length; i++) {
    const first = words[i];
    if (!first || !starts(i)) continue;
    let end = i + 1;
    for (let word = words[end]; word?.joined && end - i < RUN; word = words[++end])
      if (!word.capital && !(/^\d+$/.test(word.text) && end - i < 3)) break;
    const run = words.slice(i, end).map(({ text }) => text);
    const [head = ""] = run;
    const opener = first.begins && run.length > 1 && head !== "The" && everyday(head) && !opensName(head);
    if (!opener) say(run.join(" "), first.begins ? PERHAPS : SURE);
    if (first.begins && run.length > 1) say(run.slice(1).join(" "), opener ? SURE : LEFTOVER);
    for (let a = 0; a < run.length; a++)
      for (let b = a + 1; b <= run.length; b++) runs.add(run.slice(a, b).join(" "));
  }
}

function read({ title, details, text }: Pick<Told, "title" | "details" | "text">): Read {
  const names = new Map<string, number>();
  const runs = new Set<string>();
  const subjects = new Map<string, { titled: boolean; at: Array<Spot> }>();
  const plain = new Set<string>();
  const lines: Array<ReadonlyArray<Word>> = [];
  const say = (name: string, sure: number) => names.set(name, Math.max(names.get(name) ?? 0, sure));
  const values = details.filter(({ words }) => words).map(({ value }) => value);
  // A heading is a title of its own ("Next Steps"), whatever is under it.
  const parts = [
    title,
    ...values,
    ...text.split("\n").filter((line) => line !== "" && !line.startsWith("# ")),
  ];
  for (const [index, part] of parts.entries()) {
    const words = wordsIn(part);
    lines.push(words);
    readLine(words, say, runs);
    for (const [i, word] of words.entries()) {
      if (/^\p{Ll}/u.test(word.text)) plain.add(word.text);
      const next = words[i + 1];
      const named = word.capital && (!word.begins || (next?.capital && next.joined));
      const long = CASELESS.test(word.text) ? word.text.length > 1 : word.text.length > 3;
      if (named || !long || !/\p{L}/u.test(word.text) || everyday(word.text)) continue;
      const key = stem(word.text);
      const subject = subjects.get(key) ?? { titled: false, at: [] };
      subject.titled ||= index === 0;
      subject.at.push([index, i, i]);
      subjects.set(key, subject);
    }
  }
  // A value that is nothing but a name ("Venue: Paradiso") is one for certain, in any script.
  for (const value of values)
    if (/^(?:\p{Lu}|\p{Lo})[\p{L}\p{M} '’.&-]{1,31}$/u.test(value) && !everyday(value)) {
      const name = value.replaceAll(". ", " ");
      names.set(name, SURE);
      runs.add(name);
    }
  return { names, runs, subjects, plain, lines };
}

export const escaped = (text: string) => text.replaceAll(/[.*+?^${}()|[\]\\]/g, String.raw`\$&`);
const EDGE = String.raw`[\p{L}\p{N}]`;
/** The words on their own, and not inside others or after `not` ("York" isn't in "New York"). */
const alone = (pattern: string, flags: "u" | "iu", not = "") =>
  new RegExp(`(?<!${EDGE})${not && `(?<!${escaped(not)})`}${pattern}(?!${EDGE})`, flags);
const titled = (name: string) => escaped(name).replaceAll(" ", String.raw`\.? `);

const wholeOf = ({ title, details, text }: Told) =>
  [title, ...details.map(({ label, value }) => `${label}: ${value}`), text].join("\n");

const push = <K, V>(map: Map<K, Array<V>>, key: K, value: V) => {
  const list = map.get(key);
  if (list) list.push(value);
  else map.set(key, [value]);
};

interface Tally {
  /** How many notes there are, and how many may say a word before it's in too many to be about anything. */
  readonly all: number;
  readonly most: number;
  readonly reads: ReadonlyArray<Read>;
  readonly sure: ReadonlyMap<string, boolean>;
  /** The notes, by their place, that hold each run of capitals. */
  readonly where: ReadonlyMap<string, ReadonlyArray<number>>;
  readonly standing: ReadonlyMap<string, number>;
  readonly subjects: ReadonlyMap<string, { readonly titled: number; readonly at: ReadonlyArray<number> }>;
  readonly plain: ReadonlySet<string>;
}

const FEW = 40;

function tallyOf(reads: ReadonlyArray<Read>): Tally {
  const sure = new Map<string, boolean>();
  const standing = new Map<string, number>();
  const where = new Map<string, Array<number>>();
  const subjects = new Map<string, { titled: number; at: Array<number> }>();
  const plain = new Set<string>();
  for (const [at, one] of reads.entries()) {
    for (const [name, how] of one.names) {
      sure.set(name, (sure.get(name) ?? false) || how === SURE);
      if (how !== LEFTOVER) standing.set(name, (standing.get(name) ?? 0) + 1);
    }
    for (const run of one.runs) push(where, run, at);
    for (const [key, { titled: inTitle }] of one.subjects) {
      const subject = subjects.get(key) ?? { titled: 0, at: [] };
      subject.titled += Number(inTitle);
      subject.at.push(at);
      subjects.set(key, subject);
    }
    for (const word of one.plain) plain.add(word);
  }
  const all = reads.length;
  return {
    all,
    most: all < FEW ? Math.max(8, all * 0.85) : all * 0.6,
    reads,
    sure,
    where,
    standing,
    subjects,
    plain,
  };
}

/** Seen many times and never once inside a sentence, it's a word that happened to come first. */
function onlyOpens(name: string, words: ReadonlyArray<string>, ids: ReadonlyArray<number>, tally: Tally) {
  const [head = ""] = words;
  if (words.length > 1 && opensName(head)) return false;
  if (words.length === 1)
    return (
      ids.length < (tally.all < FEW ? 2 : 3) ||
      ids.length > 12 ||
      (tally.subjects.get(stem(name))?.titled ?? 0) > 0 ||
      tally.plain.has(name.toLowerCase()) ||
      everyday(name)
    );
  if (everyday(head) && head !== "The") return true;
  if (!tally.plain.has(head.toLowerCase())) return false;
  return words.some((_, i) => {
    if (i === 0 || !tally.sure.get(words.slice(i).join(" "))) return false;
    return (tally.where.get(words.slice(0, i).join(" ")) ?? []).every((id) => ids.includes(id));
  });
}

interface Hit {
  readonly name: string;
  readonly at: ReadonlyArray<number>;
  readonly says: RegExp;
  /** A subject or an everyday word, worth less than a name when they are put in order. */
  readonly lesser: boolean;
}

function properNames(notes: ReadonlyArray<Told>, tally: Tally, isMe: (name: string) => boolean) {
  const found: Array<{ readonly name: string; readonly at: ReadonlyArray<number> }> = [];
  for (const [name, isSure] of tally.sure) {
    const at =
      CASELESS.test(name) && isSure
        ? notes.flatMap((note, i) => (wholeOf(note).includes(name) ? [i] : []))
        : (tally.where.get(name) ?? []);
    const words = name.split(" ");
    if (at.length < 2 || at.length > tally.most || name.length < (isSure ? 2 : 3)) continue;
    if ((tally.standing.get(name) ?? 0) < Math.max(1, at.length * 0.1)) continue;
    if (isMe(name) || words.every(isPlain) || (!isSure && onlyOpens(name, words, at, tally))) continue;
    found.push({ name, at });
  }
  const names: Array<Hit> = [];
  const places: Array<string> = [];
  const byWord = new Map<string, Array<Hit>>();
  const slack = tally.all > 100 ? 3 : 0;
  // A longer name takes its shorter ones with it, unless they also stand alone.
  for (const { name, at: every } of found.toSorted((a, b) => b.name.length - a.name.length)) {
    const words = name.split(" ").filter((word) => word !== "The");
    const [head = ""] = words;
    const longer = opensName(head) ? undefined : places.find((other) => other.endsWith(` ${name}`));
    const says = CASELESS.test(name)
      ? new RegExp(escaped(name), "iu")
      : alone(titled(name), "u", longer?.slice(0, -name.length));
    const at = longer
      ? every.filter((i) => {
          const note = notes[i];
          return note !== undefined && says.test(wholeOf(note));
        })
      : every;
    if (at.length < 2) continue;
    if (
      !longer &&
      (byWord.get(head) ?? []).some(
        (other) => ` ${other.name} `.includes(` ${name} `) && at.length <= other.at.length + slack,
      )
    )
      continue;
    if (name.startsWith("The ") && (tally.where.get(words.join(" "))?.length ?? 0) > at.length) continue;
    const hit = { name, at, says, lesser: false };
    names.push(hit);
    if (words.length > 1 && opensName(head)) places.push(name);
    for (const word of words) push(byWord, word, hit);
  }
  return { names, places, slack };
}

type Placed = readonly [note: number, ...Spot];

/** "lock" that is nearly always "broken lock" is a broken lock. */
function grown(start: string, all: ReadonlyArray<Placed>, reads: ReadonlyArray<Read>) {
  let name = start;
  let spots = all;
  const beside = ([note, line, from, to]: Placed, by: -1 | 1) => {
    const words = reads[note]?.lines[line];
    const word = words?.[by < 0 ? from - 1 : to + 1];
    const joined = by < 0 ? words?.[from]?.joined : word?.joined;
    if (!word || !joined) return undefined;
    // A particle after a word belongs to the sentence. Only an honorific belongs to the name.
    if (by > 0 && HIRAGANA.test(word.text) && !/^(?:さん|さま)$/.test(word.text)) return undefined;
    return word.text.toLowerCase();
  };
  for (let turn = 0; turn < 3; turn++) {
    const before = name;
    for (const by of [-1, 1] as const) {
      const counts = new Map<string, number>();
      for (const spot of spots) {
        const word = beside(spot, by);
        if (word !== undefined) counts.set(word, (counts.get(word) ?? 0) + 1);
      }
      const [word, count] = [...counts].toSorted((a, b) => b[1] - a[1])[0] ?? ["", 0];
      if (word === "" || count < spots.length * 0.8) continue;
      const space = CASELESS.test(word) ? "" : " ";
      name = by < 0 ? `${word}${space}${name}` : `${name}${space}${word}`;
      spots = spots
        .filter((spot) => beside(spot, by) === word)
        .map(([note, line, from, to]) => (by < 0 ? [note, line, from - 1, to] : [note, line, from, to + 1]));
    }
    if (name === before) break;
  }
  return { name, spots, phrase: name !== start };
}

/** What isn't a name but is what notes are about: in a title, and in three notes or more. */
function subjectsIn(tally: Tally, { names, places, slack }: ReturnType<typeof properNames>): Array<Hit> {
  const taken = new Map(names.map(({ name, at }) => [name.toLowerCase(), at.length]));
  const least = Math.max(3, Math.ceil(tally.all / 250));
  const few = tally.all < FEW;
  const found: Array<Hit> = [];
  for (const [key, subject] of [...tally.subjects].toSorted((a, b) => b[1].at.length - a[1].at.length)) {
    if (HIRAGANA.test(key)) continue;
    // Two characters of Chinese or Japanese already say something. In an alphabet it takes a third note to be sure.
    const dense = DENSE.test(key);
    const enough = (dense || subject.titled > 1) && few ? 2 : least;
    if (!(subject.titled > 0 && subject.at.length >= enough) && !(dense && subject.at.length >= least))
      continue;
    if (subject.at.length > (few ? tally.most : tally.all * 0.4)) continue;
    const all = subject.at.flatMap((note) =>
      (tally.reads[note]?.subjects.get(key)?.at ?? []).map((spot): Placed => [note, ...spot]),
    );
    const forms = new Map<string, number>();
    for (const [note, line, from] of all) {
      const form = tally.reads[note]?.lines[line]?.[from]?.text.toLowerCase() ?? key;
      forms.set(form, (forms.get(form) ?? 0) + 1);
    }
    const form = [...forms].toSorted((a, b) => b[1] - a[1])[0]?.[0] ?? key;
    const { name: low, spots, phrase } = grown(form, all, tally.reads);
    const at = phrase ? [...new Set(spots.map(([note]) => note))] : subject.at;
    if (at.length < 2 || taken.has(low)) continue;
    const place = places.find((one) => one.toLowerCase().endsWith(` ${low}`));
    if (
      !place &&
      [...taken].some(([one, count]) => ` ${one} `.includes(` ${low} `) && at.length <= count + slack)
    )
      continue;
    taken.set(low, at.length);
    const says = CASELESS.test(low)
      ? new RegExp(phrase ? escaped(low) : `${escaped(low)}|${escaped(key)}`, "iu")
      : phrase
        ? alone(escaped(low), "iu")
        : alone(`(?:${escaped(low)}|${escaped(key)}s?)`, "iu", place?.slice(0, -low.length));
    found.push({ name: low.charAt(0).toUpperCase() + low.slice(1), at, says, lesser: true });
  }
  return found;
}

/** "Will, Pia Bos", "Will, Otto Vos": an everyday word, until title after title opens with it. */
function headsOf(notes: ReadonlyArray<Told>, taken: ReadonlySet<string>): Array<Hit> {
  const heads = new Map<string, Array<number>>();
  for (const [i, { title }] of notes.entries()) {
    const word = /^(\p{Lu}\p{Ll}{2,})[,:]\s/u.exec(title)?.[1];
    if (word !== undefined && everyday(word)) push(heads, word, i);
  }
  const least = Math.max(3, Math.ceil(notes.length / 250));
  return [...heads].flatMap(([name, at]) =>
    at.length >= least && !taken.has(name.toLowerCase())
      ? [{ name, at, says: new RegExp(`^${name}(?=[,:])`, "u"), lesser: true }]
      : [],
  );
}

const DAY_MS = 86_400_000;
const WEEK = 7;

/** What each note says, kept until its words change: reading is the slow part, and one note changes at a time. */
export class Namer {
  readonly #reads = new Map<string, { readonly whole: string; readonly read: Read }>();

  #read(note: Told): Read {
    const whole = wholeOf(note);
    const known = this.#reads.get(note.id);
    if (known?.whole === whole) return known.read;
    const fresh = read(note);
    this.#reads.set(note.id, { whole, read: fresh });
    return fresh;
  }

  /** Every name in the notes, the busiest first. `me` is whose record it is, whom every note is about. */
  name(
    notes: ReadonlyArray<Told>,
    now: number,
    {
      me = [],
      hidden = [],
    }: { readonly me?: ReadonlyArray<string>; readonly hidden?: ReadonlyArray<string> } = {},
  ): Naming {
    const ids = new Set(notes.map(({ id }) => id));
    for (const id of this.#reads.keys()) if (!ids.has(id)) this.#reads.delete(id);
    const tally = tallyOf(notes.map((note) => this.#read(note)));
    const own = new Set(me.map((name) => name.toLowerCase()));
    const proper = properNames(notes, tally, (name) => own.has(name.toLowerCase()));
    const more = subjectsIn(tally, proper).filter(({ name }) => !own.has(name.toLowerCase()));
    const taken = new Set([...proper.names, ...more].map(({ name }) => name.toLowerCase()));
    const off = new Set(hidden);
    const rank = ({ at, lesser }: Hit) =>
      at.reduce((sum, i) => {
        const { made, used } = notes[i] ?? { made: 0, used: 0 };
        return sum + 1 / (1 + Math.max(0, now - made) / DAY_MS / WEEK) + used * 0.6;
      }, Math.log(at.length)) - (lesser ? 1.2 : 0);
    const names = [...proper.names, ...more, ...headsOf(notes, taken)]
      .filter(({ name }) => !off.has(name))
      .map((hit) => ({ hit, rank: rank(hit) }))
      .toSorted((a, b) => b.rank - a.rank)
      .map(({ hit: { name, at, says } }): Name => ({
        name,
        ids: at.flatMap((i) => notes[i]?.id ?? []),
        says,
      }));
    const on = new Map<string, Array<Name>>();
    for (const name of names) for (const id of name.ids) push(on, id, name);
    return { notes, names, on, by: new Map(names.map((name) => [name.name, name])) };
  }
}

const THREE = 3;
/** Three names that between them cover the most ground, so one busy week can't fill all three. */
export function leading({ names }: Naming): ReadonlyArray<Name> {
  const picked: Array<Name> = [];
  const seen = new Set<string>();
  for (const [overlap, least] of [
    [0.34, 3],
    [0.5, 2],
    [1, 2],
  ] as const)
    for (const name of names) {
      if (picked.length === THREE) return picked;
      const again = name.ids.filter((id) => seen.has(id)).length;
      if (picked.includes(name) || name.ids.length < least || again > name.ids.length * overlap) continue;
      picked.push(name);
      for (const id of name.ids) seen.add(id);
    }
  return picked;
}

/** What else the notes of a page say, and how many of them. */
export function together(
  { on }: Naming,
  given: ReadonlyArray<string>,
  ids: ReadonlyArray<string>,
): ReadonlyArray<{ readonly name: string; readonly count: number }> {
  const counts = new Map<string, number>();
  const known = given.map((name) => name.toLowerCase());
  const isGiven = (name: string) => known.some((one) => one.includes(name) || name.includes(one));
  for (const id of ids)
    for (const { name } of on.get(id) ?? [])
      if (!isGiven(name.toLowerCase())) counts.set(name, (counts.get(name) ?? 0) + 1);
  return [...counts]
    .filter(
      ([, count]) => count >= Math.min(2, ids.length - 1) && count < ids.length + Number(ids.length < 4),
    )
    .toSorted((a, b) => b[1] - a[1])
    .slice(0, THREE)
    .map(([name, count]) => ({ name, count }));
}

/** The names a text says, for one that isn't a note yet. */
export const namesIn = ({ names }: Naming, text: string): ReadonlyArray<Name> =>
  names.filter(({ says }) => says.test(text));

/** The notes most like one: sharing a rare name says more than sharing a common one. */
export function near({ on }: Naming, id: string): ReadonlyArray<string> {
  const close = new Map<string, number>();
  for (const { ids } of on.get(id) ?? [])
    for (const other of ids)
      if (other !== id) close.set(other, (close.get(other) ?? 0) + 1 / Math.log2(ids.length + 1));
  return [...close].toSorted((a, b) => b[1] - a[1] || (a[0] < b[0] ? 1 : -1)).map(([other]) => other);
}

/** The notes that say every one of the names. */
export function sharing({ by, notes }: Naming, names: ReadonlyArray<string>): ReadonlyArray<string> {
  const sets = names.map((name) => new Set(by.get(name)?.ids));
  return notes.flatMap(({ id }) => (sets.every((set) => set.has(id)) ? [id] : []));
}
