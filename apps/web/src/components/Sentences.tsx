import { File } from "@phosphor-icons/react";
import { Link } from "@tanstack/react-router";

import type { Phrase, Sentence } from "../brief.ts";

/** Longer than this, a word may have to break itself. */
const LONG = 18;
/** The mark before a title never ends a line on its own, and the count after a name never begins one. */
const firstWord = (text: string) => {
  const at = text.search(/\s/);
  const first = at === -1 ? text : text.slice(0, at);
  return first.length > LONG ? ["", text] : [first, text.slice(first.length)];
};
const lastWord = (text: string) => {
  const at = text.search(/\s\S*$/);
  const last = text.slice(at + 1);
  return last.length > LONG ? [text, ""] : [text.slice(0, at + 1), last];
};

function Leads({ phrase, used }: { readonly phrase: Phrase; readonly used: boolean }) {
  if ("note" in phrase) {
    const [first, rest] = firstWord(phrase.text);
    return (
      <Link
        to="/n/$noteId"
        params={{ noteId: phrase.note }}
        // Going from one to the next stays in the list it was opened from, so Back still leads there.
        replace={phrase.step !== undefined}
        className="leads"
        data-note={phrase.step === undefined || undefined}
        data-used={used || undefined}
        data-step={phrase.step}
      >
        <span className="with">
          {phrase.step === undefined && <File weight="fill" aria-hidden />}
          {first}
        </span>
        {rest}
      </Link>
    );
  }
  const { text, place, count, soft } = phrase;
  const [rest, last] = lastWord(text);
  return (
    <Link
      to="/"
      search={{ ...place }}
      className="leads"
      data-soft={soft}
      data-used={used || place.week !== undefined || undefined}
      data-names={
        count === undefined ? undefined : place.name === undefined ? undefined : [place.name].flat().at(-1)
      }
      aria-label={count === undefined ? undefined : `${text}, ${count} ${count === 1 ? "note" : "notes"}`}
    >
      {count === undefined ? (
        text
      ) : (
        <>
          {rest}
          <span className="with">
            {last}
            <sup aria-hidden>{count}</sup>
          </span>
        </>
      )}
    </Link>
  );
}

const wordsOf = (sentence: Sentence) =>
  sentence.map((part) => (typeof part === "string" ? part : part.text)).join("");

/** Sentences whose words lead to what they speak of. */
export const Sentences = ({
  said,
  isUsed = () => false,
}: {
  readonly said: ReadonlyArray<Sentence>;
  /** Whether an AI used a note this week, which its line says. */
  readonly isUsed?: (noteId: string) => boolean;
}) =>
  said.map((sentence) => (
    <p key={wordsOf(sentence)}>
      {sentence.map((part, i) =>
        typeof part === "string" ? (
          part
        ) : (
          <Leads key={i} phrase={part} used={"note" in part && isUsed(part.note)} />
        ),
      )}
    </p>
  ));
