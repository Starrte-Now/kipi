import { MagnifyingGlass, X } from "@phosphor-icons/react";
import { Link } from "@tanstack/react-router";
import { useState } from "react";

import { daysAgo } from "../brief.ts";
import { ASK, askHere } from "../finding.ts";
import { showName } from "../mine.ts";
import type { Name } from "../naming.ts";
import { NAMES_TITLE } from "../place.ts";
import type { Home } from "../told.ts";
import { Back } from "./Back.tsx";
import { plural } from "./Rows.tsx";

type Order = "letter" | "late" | "most";
const ORDERS = [
  ["letter", "A to Z"],
  ["late", "Latest"],
  ["most", "Most notes"],
] as const satisfies ReadonlyArray<readonly [Order, string]>;

/** A handful reads best with the busiest first, a crowd by letter. */
const CROWD = 40;
/** Kept while the tab is open, so Back from a name finds the page as it was. */
let kept: { readonly order?: Order; readonly asked: string } = { asked: "" };

const bare = (name: string) => name.replace(/^The /, "");
const letterOf = (name: string) => {
  const [first = ""] = bare(name);
  if (/\d/.test(first)) return "0 to 9";
  if (/\p{sc=Han}/u.test(first)) return "漢字";
  if (/[\p{sc=Hiragana}\p{sc=Katakana}]/u.test(first)) return "かな";
  return first.toUpperCase();
};
const sizeOf = (count: number) =>
  count >= 100 ? "100 or more" : count >= 20 ? "20 or more" : count >= 5 ? "5 or more" : "A few";
const MONTH = new Intl.DateTimeFormat("en-GB", { month: "long", year: "numeric" });
function lateOf(made: number, now: number) {
  const days = daysAgo(made, now);
  return days === 0 ? "Today" : days === 1 ? "Yesterday" : days < 7 ? "This week" : MONTH.format(made);
}

/** Every name the record keeps coming back to. */
export function Names({ home: { naming, hidden, now }, ai }: { readonly home: Home; readonly ai: string }) {
  const [asked, setAsked] = useState(kept.asked);
  const [picked, setPicked] = useState(kept.order);
  const order = picked ?? (naming.names.length < CROWD ? "most" : "letter");
  const ask = (text: string) => {
    kept = { ...kept, asked: text };
    setAsked(text);
  };
  const made = new Map(naming.notes.map((note) => [note.id, note.made]));
  const latest = ({ ids }: Name) => Math.max(0, ...ids.map((id) => made.get(id) ?? 0));
  const text = asked.trim().toLowerCase();
  const found = naming.names
    .filter(({ name }) => name.toLowerCase().includes(text))
    .toSorted((a, b) =>
      order === "letter"
        ? bare(a.name).localeCompare(bare(b.name), undefined, { numeric: true })
        : order === "most"
          ? b.ids.length - a.ids.length
          : latest(b) - latest(a) || b.ids.length - a.ids.length,
    );
  const groups = Map.groupBy(found, (name) =>
    order === "letter"
      ? letterOf(name.name)
      : order === "most"
        ? sizeOf(name.ids.length)
        : lateOf(latest(name), now),
  );
  const all = plural(naming.names.length, "name", "names");
  return (
    <section className="overview names-page" data-wide>
      <Back ai={ai} />
      <header className="record-head">
        <h1>{NAMES_TITLE}</h1>
        <p>
          <span role="status">{text === "" ? all : `${found.length} of ${all}`}</span>. Nobody made this list,
          and it changes as your notes do.
          {hidden.length > 0 && (
            <>
              {" "}
              You hid{" "}
              {hidden.map((name, i) => (
                <span key={name}>
                  {i > 0 && (i === hidden.length - 1 ? " and " : ", ")}
                  <button
                    type="button"
                    className="quiet"
                    aria-label={`Show ${name} again`}
                    onClick={() => showName(name)}
                  >
                    {name}
                  </button>
                </span>
              ))}
              . Press {hidden.length === 1 ? "it" : "one"} to bring it back.
            </>
          )}
        </p>
      </header>
      <div className="names-tools">
        <div className="home-ask">
          <MagnifyingGlass size={26} weight="bold" aria-hidden />
          <input
            id={ASK}
            type="text"
            aria-label="Find a name"
            placeholder="Which one?"
            autoComplete="off"
            value={asked}
            onChange={(event) => ask(event.currentTarget.value)}
            onKeyDown={(event) => {
              if (event.key !== "Escape") return;
              event.preventDefault();
              if (asked === "") event.currentTarget.blur();
              else ask("");
            }}
          />
          {asked !== "" && (
            <button
              type="button"
              className="ghost"
              aria-label="Clear"
              onClick={() => {
                ask("");
                askHere();
              }}
            >
              <X size={22} aria-hidden />
            </button>
          )}
        </div>
        <div role="group" aria-label="Order">
          {ORDERS.map(([key, label]) => (
            <button
              key={key}
              type="button"
              className="ghost"
              aria-pressed={order === key}
              onClick={() => {
                kept = { ...kept, order: key };
                setPicked(key);
              }}
            >
              {label}
            </button>
          ))}
        </div>
      </div>
      {found.length === 0 ? (
        <p className="names-none">
          {text === "" ? (
            "Nothing keeps coming up yet."
          ) : (
            <>
              No name has “{asked.trim()}” in it.{" "}
              <Link to="/" search={{ q: asked.trim() }}>
                Look in the notes instead
              </Link>
            </>
          )}
        </p>
      ) : (
        <ol className="names">
          {[...groups].map(([label, names]) => (
            <li key={label}>
              <h2>{label}</h2>
              <ul>
                {names.map(({ name, ids }) => (
                  <li key={name}>
                    <Link
                      to="/"
                      search={{ name }}
                      data-line
                      aria-label={`${name}, ${plural(ids.length, "note", "notes")}`}
                    >
                      <b>{name}</b> <small>{ids.length}</small>
                    </Link>
                  </li>
                ))}
              </ul>
            </li>
          ))}
        </ol>
      )}
    </section>
  );
}
