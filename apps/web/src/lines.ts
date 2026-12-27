import type { Term } from "./asking.ts";
import type { Told } from "./naming.ts";

export interface Piece {
  readonly text: string;
  readonly hit?: true;
}

const LONG = 220;
const DETAILS = 3;

const linesOf = ({ text }: Told) => text.split("\n").filter((line) => line !== "" && !line.startsWith("# "));
const detailsOf = ({ details }: Told) => details.map(({ label, value }) => `${label}: ${value}`);

/** Cut to where the words are, so a long paragraph still shows them. */
function around(line: string, at: number): string {
  if (line.length <= LONG || at < LONG / 2) return line.slice(0, LONG * 2);
  const from = line.lastIndexOf(" ", at - 60) + 1;
  return `…${line.slice(from, from + LONG * 2)}`;
}

/** A line of a note in a list: the sentence that says most of what was asked and the title doesn't, or its first. */
export function lineOf(note: Told, terms: ReadonlyArray<Pick<Term, "says">> = []): ReadonlyArray<Piece> {
  const own = linesOf(note);
  const first = own[0] ?? detailsOf(note).slice(0, DETAILS).join(", ");
  if (terms.length === 0) return [{ text: first.slice(0, LONG * 2) }];
  const worth = (line: string) =>
    terms.reduce((sum, { says }) => sum + (says.test(line) ? (says.test(note.title) ? 1 : 3) : 0), 0);
  const [best] = [...own.flatMap((line) => line.split(/(?<=[.!?。])\s+/)), ...detailsOf(note)]
    .map((line) => ({ line, worth: worth(line) }))
    .toSorted((a, b) => b.worth - a.worth);
  if (!best || best.worth === 0) return [{ text: first.slice(0, LONG * 2) }];
  const found = terms
    .flatMap(({ says }) => {
      const match = says.exec(best.line);
      return match && match[0] !== "" ? [{ from: match.index, to: match.index + match[0].length }] : [];
    })
    .toSorted((a, b) => a.from - b.from);
  const line = around(best.line, found[0]?.from ?? 0);
  // What was cut from the front moves every place along.
  const cut = line.startsWith("…") ? best.line.indexOf(line.slice(1)) - 1 : 0;
  const pieces: Array<Piece> = [];
  let at = 0;
  for (const { from, to } of found) {
    const start = from - cut;
    const end = to - cut;
    if (start < at || end > line.length) continue;
    if (start > at) pieces.push({ text: line.slice(at, start) });
    pieces.push({ text: line.slice(start, end), hit: true });
    at = end;
  }
  if (at < line.length) pieces.push({ text: line.slice(at) });
  return pieces;
}
