import { requirementsOf, ulid } from "@kipi/core";
import { MagnifyingGlass, X } from "@phosphor-icons/react";
import { Link, useLocation, useNavigate, useRouter } from "@tanstack/react-router";
import { useEffect, useEffectEvent, useLayoutEffect, useMemo, useRef, useState } from "react";
import type { FocusEvent, PointerEvent, ReactNode } from "react";

import { detailsFor, exactName, toHand } from "../asking.ts";
import { aiName, answerSaid, briefOf, partSaid } from "../brief.ts";
import type { Sentence } from "../brief.ts";
import { ASK, askHere } from "../finding.ts";
import { keepNote } from "../keeping.ts";
import { hideName, showName, useMine } from "../mine.ts";
import { sharing } from "../naming.ts";
import type { Name, Naming } from "../naming.ts";
import { PHONE } from "../motion.ts";
import type { Ai } from "../offer.ts";
import { isPart, namesAt, notesAt, partOf, titleOf } from "../place.ts";
import type { Place } from "../place.ts";
import { reachable, useRecord } from "../record.ts";
import { parsedNotes } from "../review.ts";
import type { Home } from "../told.ts";
import { toast } from "../toast.tsx";
import { track } from "../usage.ts";
import { Back } from "./Back.tsx";
import { Brief, Circle } from "./Brief.tsx";
import { Elsewhere } from "./Elsewhere.tsx";
import { Ledger } from "./Ledger.tsx";
import { FirstNeed } from "./NeedsYou.tsx";
import { plural } from "./Rows.tsx";
import { MissingFromSearch } from "./SearchGap.tsx";
import { Sentences } from "./Sentences.tsx";
import { Slips } from "./Slips.tsx";
import { ConnectOffer } from "./Welcome.tsx";

const TYPING_MS = 120;
const firstLine = () => document.querySelector<HTMLElement>(".home-notes [data-line]");

/** The page asks before it shows. What is typed is looked for as it's typed, and is in the address, so Back keeps it. */
export function Ask({
  place,
  hint,
  onKeep,
}: {
  readonly place: Place;
  readonly hint: string;
  readonly onKeep: () => void;
}) {
  const navigate = useNavigate();
  const router = useRouter();
  const finding = useLocation({ select: ({ state }) => state.finding });
  const { q = "" } = place;
  const [typed, setTyped] = useState(q);
  const [asked, setAsked] = useState(q);
  // The address moved without them typing: Back, or a name pressed.
  if (asked !== q) {
    setAsked(q);
    if (typed.trim() !== q.trim()) setTyped(q);
  }
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  useEffect(() => () => clearTimeout(timer.current), []);
  const line = useRef<HTMLDivElement>(null);
  // The sentences above answer too, and are longer or shorter for it. The line being typed on stays where it is.
  const answered = useRef(q);
  useLayoutEffect(() => {
    if (answered.current === q) return;
    answered.current = q;
    if (line.current?.contains(document.activeElement) && matchMedia(PHONE).matches)
      line.current.scrollIntoView({ block: "start", behavior: "instant" });
  }, [q]);
  const begin = useEffectEvent(() => {
    askHere();
    // Once: a reload isn't asking again.
    void navigate({
      to: "/",
      search: { ...place },
      state: { finding: "asked" },
      replace: true,
      resetScroll: false,
    });
  });
  useEffect(() => {
    if (finding === "now") begin();
  }, [finding]);
  const go = (text: string) => {
    clearTimeout(timer.current);
    timer.current = undefined;
    const { q: _q, any: _any, ...rest } = place;
    void navigate({
      to: "/",
      search: { ...rest, ...(text.trim() !== "" && { q: text }) },
      replace: true,
      resetScroll: false,
      state: (state) => ({ ...state }),
    });
  };
  const change = (text: string) => {
    setTyped(text);
    clearTimeout(timer.current);
    timer.current = setTimeout(() => go(text), TYPING_MS);
  };
  /** A press that comes sooner than the pause still finds what was typed, and Back leads to it. */
  const settle = () => timer.current !== undefined && go(typed);
  return (
    <div ref={line} className="home-ask" data-usage="home-ask">
      <MagnifyingGlass size={30} weight="bold" aria-hidden />
      <input
        id={ASK}
        type="text"
        enterKeyHint="search"
        aria-label={hint}
        placeholder={hint}
        autoComplete="off"
        value={typed}
        onChange={(event) => change(event.currentTarget.value)}
        onBlur={settle}
        onKeyDown={(event) => {
          if (event.nativeEvent.isComposing) return;
          if (event.key === "Enter" && (event.metaKey || event.ctrlKey)) {
            event.preventDefault();
            settle();
            if (typed.trim() !== "") onKeep();
          } else if (event.key === "Enter") {
            event.preventDefault();
            settle();
            // Drawn after what was typed is looked for.
            setTimeout(() => typed.trim() !== "" && firstLine()?.click(), 0);
          } else if (event.key === "ArrowDown") {
            event.preventDefault();
            firstLine()?.focus();
          } else if (event.key === "Escape") {
            event.preventDefault();
            if (typed !== "") {
              setTyped("");
              go("");
            } else if (finding) router.history.back();
            else event.currentTarget.blur();
          }
        }}
      />
      <kbd>⌘K</kbd>
      {typed !== "" && (
        <button
          type="button"
          className="ghost"
          aria-label="Clear"
          onClick={() => {
            setTyped("");
            go("");
            askHere();
          }}
        >
          <X size={22} aria-hidden />
        </button>
      )}
    </div>
  );
}

const NAMES = 3;

/** The names that say what was typed, the one that is exactly it first. */
function Named({ names, asked }: { readonly names: ReadonlyArray<Name>; readonly asked: string }) {
  const text = asked.trim().toLowerCase();
  const exact = exactName(asked, { names });
  const found = names
    .filter(({ name }) => name.toLowerCase().includes(text))
    .toSorted((a, b) => Number(b === exact) - Number(a === exact))
    .slice(0, NAMES);
  if (found.length === 0) return null;
  return (
    <ol className="ledger" aria-label="Names">
      {found.map(({ name, ids }) => (
        <li key={name}>
          <Link to="/" search={{ name }} data-line data-name>
            <small>{plural(ids.length, "note", "notes")}</small>
            <b>{name}</b>
          </Link>
        </li>
      ))}
    </ol>
  );
}

/** The same record laid out other ways, for when the question isn't what but when or where. */
const OtherWays = ({ dated }: { readonly dated: boolean }) => (
  <p className="other-ways">
    Also as{" "}
    {dated && (
      <>
        <Link to="/" search={{ view: "timeline" }}>
          a timeline
        </Link>{" "}
        or{" "}
      </>
    )}
    <Link to="/" search={{ view: "folders" }}>
      folders
    </Link>
  </p>
);

/** Every name on a page, each a press from its own notes. */
function Heading({ place, ai }: { readonly place: Place; readonly ai: string }) {
  const names = namesAt(place);
  if (names.length < 2) return <h1>{titleOf(place, ai)}</h1>;
  return (
    <h1 data-several>
      {names.map((name, i) => (
        <span key={name}>
          {i > 0 && <i> and </i>}
          <Link to="/" search={{ name }} title={`Only ${name}`}>
            {name}
          </Link>
        </span>
      ))}
    </h1>
  );
}

function About({ place, home, ai }: { readonly place: Place; readonly home: Home; readonly ai: string }) {
  const names = namesAt(place);
  const count = partOf(place, home.naming, home.now).length;
  if (names.length === 0) return <p>{plural(count, "note", "notes")}</p>;
  if (place.week === undefined)
    return (
      <p>
        {plural(count, "note mentions", "notes mention")}{" "}
        {names.length === 1 ? "it" : names.length === 2 ? "both" : `all ${names.length}`}
      </p>
    );
  const { week: _week, ...all } = place;
  const whole = partOf(all, home.naming, home.now).length;
  return (
    <p>
      {count} of {whole}, only {place.week === "new" ? "the new ones" : `what ${ai} used`} this week.{" "}
      <Link to="/" search={all} replace className="quiet">
        Show all {whole}
      </Link>
    </p>
  );
}

/** What each application still lacks, which its note lists as what it needs. */
function useMissing(now: number) {
  const { client } = useRecord();
  return (noteId: string) => {
    const notes = parsedNotes(client);
    const note = notes.find(({ id }) => id === noteId);
    return note?.data["requirements"] === undefined
      ? 0
      : requirementsOf(note, notes, now).filter(({ status }) => status === "missing").length;
  };
}

/** The details an answer is still owed about. */
function useWaiting() {
  const { proposals } = useRecord();
  return useMemo(() => {
    const fields = new Set(
      proposals?.flatMap(({ items }) =>
        items.flatMap(({ noteId, patch }) => Object.keys(patch.fields).map((field) => `${noteId} ${field}`)),
      ),
    );
    return (noteId: string, field: string) => fields.has(`${noteId} ${field.split(".")[0]}`);
  }, [proposals]);
}

/** Resting on a name shows which of the notes say it, before anyone goes there. */
function usePointed(naming: Naming, names: ReadonlyArray<string>) {
  const [name, setName] = useState<string>();
  const look = ({ target }: { readonly target: EventTarget }) =>
    setName(
      target instanceof Element ? target.closest<HTMLElement>("[data-names]")?.dataset["names"] : undefined,
    );
  const leave = () => setName(undefined);
  const known = name !== undefined && naming.by.has(name);
  return {
    ids: useMemo(
      () => (known ? new Set(sharing(naming, [...names, name])) : undefined),
      [known, name, names, naming],
    ),
    on: {
      // A finger rests on nothing.
      onPointerOver: (event: PointerEvent) => event.pointerType === "mouse" && look(event),
      onPointerLeave: leave,
      onFocus: (event: FocusEvent) => event.target.matches(":focus-visible") && look(event),
      onBlur: leave,
    },
  };
}

/** Home, and every part of it: the record said back beside the notes it speaks of, and what is typed answered in place. */
export function HomePage({
  place,
  home,
  ai,
  phone,
  dated,
  off,
  onKeys,
}: {
  readonly place: Place;
  readonly home: Home;
  readonly ai: Ai;
  readonly phone: boolean;
  /** Enough of the record has dates to lay it out in years. */
  readonly dated: boolean;
  /** What disagrees, if anything does. */
  readonly off: string | undefined;
  readonly onKeys: () => void;
}) {
  const { status } = useRecord();
  const navigate = useNavigate();
  const router = useRouter();
  const { copied } = useMine();
  const waiting = useWaiting();
  const missing = useMissing(home.now);
  const { naming, every, items, now, hidden } = home;
  const part = isPart(place);
  const names = namesAt(place);
  const by = aiName(ai?.used?.by ?? []);
  const { notes, answer } = useMemo(() => notesAt(place, naming, every, now), [place, naming, every, now]);
  const worked = useMemo(
    () => new Set(naming.notes.flatMap((note) => (note.used > 0 ? [note.id] : []))),
    [naming],
  );
  const asking = { naming, now, missing };
  const said: ReadonlyArray<Sentence> = answer
    ? answerSaid(place, notes, by, asking)
    : part
      ? partSaid(place, notes, by, asking)
      : briefOf(asking, hidden.length);
  const hands = answer ? detailsFor(answer, notes) : toHand(notes, { every: naming.notes, copied, now });
  const only = usePointed(naming, names);

  const chars = place.q?.trim().length ?? 0;
  const tried = useRef({ chars: 0, results: 0, opened: false });
  useEffect(() => {
    if (chars > 0) tried.current = { chars, results: notes.length, opened: false };
  }, [chars, notes.length]);
  useEffect(
    () => () => {
      const { chars: typed, opened, results } = tried.current;
      // Left for a note, a file or one of Kipi's pages, it led somewhere.
      const left = router.state.location.pathname !== "/";
      if (typed > 0) track("find", { chars: typed, results, opened: opened || left });
    },
    [router],
  );

  const keep = async () => {
    const title = (document.querySelector<HTMLInputElement>(`#${ASK}`)?.value ?? place.q ?? "").trim();
    if (title === "") return;
    const id = ulid();
    const problem = await keepNote(id, title);
    if (problem !== undefined) return toast.error(problem);
    toast.success("Kept in your record");
    await navigate({ to: "/n/$noteId", params: { noteId: id } });
  };
  const all = part && answer ? notesAt({ q: place.q ?? "" }, naming, every, now).notes.length : 0;
  const terms = answer?.terms ?? names.flatMap((name) => naming.by.get(name) ?? []);

  return (
    <section className="overview home" data-part={part || undefined}>
      <div className="home-say">
        {part ? (
          <header className="part-head">
            <Circle used={notes.some(({ used }) => used > 0)} />
            <div>
              <Back ai={by} />
              <Heading place={place} ai={by} />
              <About place={place} home={home} ai={by} />
            </div>
          </header>
        ) : (
          <>
            <h1 className="sr-only">Home</h1>
            <Brief naming={naming} now={now} ai={ai} phone={phone} />
          </>
        )}
        <div className="brief-lines" {...only.on}>
          <Sentences said={said} isUsed={(id) => worked.has(id)} />
          {!part && !answer && <FirstNeed />}
          {!part && !answer && off && (
            <p>
              <Link to="/today" className="leads warn">
                {off}
              </Link>
              .
            </p>
          )}
        </div>
        <Ask
          key={`${names.join("\n")} ${place.week}`}
          place={place}
          hint={part ? (names.length === 1 ? `Find in ${names[0]}` : "Find in these") : "What do you need?"}
          onKeep={() => void keep()}
        />
        <Slips
          hands={hands}
          now={now}
          waiting={waiting}
          onCopy={() => {
            tried.current = { ...tried.current, opened: true };
          }}
        />
        {!part && !answer && <MissingFromSearch online={status === "live"} />}
        {!part && !answer && <ConnectOffer ai={ai} />}
      </div>
      <section className="home-notes" aria-label="Notes">
        <p className="sr-only" role="status">
          {answer && `${plural(notes.length, "note", "notes")} found`}
        </p>
        {answer && place.q !== undefined && !part && <Named names={naming.names} asked={place.q} />}
        <Ledger
          key={JSON.stringify({ ...place, q: undefined })}
          list={JSON.stringify(place)}
          notes={notes}
          items={items}
          terms={terms}
          now={now}
          only={only.ids}
        />
        {answer && place.q !== undefined && (
          <>
            {!part && <Elsewhere asked={place.q} onKeys={onKeys} />}
            <Instead
              place={place}
              apart={answer.apart}
              wide={all > notes.length ? all : 0}
              online={reachable(status)}
              onKeep={() => void keep()}
            />
          </>
        )}
        {!answer && names.length === 1 && names[0] !== undefined && naming.by.has(names[0]) && (
          <Hide name={names[0]} />
        )}
        {!answer && !part && <OtherWays dated={dated} />}
      </section>
    </section>
  );
}

const Other = ({
  place,
  count,
  children,
}: {
  readonly place: Place;
  readonly count: number;
  readonly children: ReactNode;
}) => (
  <li>
    <Link to="/" search={{ ...place }} replace resetScroll={false} data-line>
      <small>{plural(count, "note", "notes")}</small>
      <b>{children}</b>
    </Link>
  </li>
);

/** What else can be done with what was typed. */
function Instead({
  place,
  apart,
  wide,
  online,
  onKeep,
}: {
  readonly place: Place;
  readonly apart: number;
  readonly wide: number;
  readonly online: boolean;
  readonly onKeep: () => void;
}) {
  const asked = `“${(place.q ?? "").trim()}”`;
  return (
    <ol className="ledger instead" aria-label="Or">
      {apart > 0 && (
        <Other place={{ ...place, any: true }} count={apart}>
          With {asked} {/\s/.test((place.q ?? "").trim()) ? "in any order" : "inside other words"}
        </Other>
      )}
      {wide > 0 && place.q !== undefined && (
        <Other place={{ q: place.q }} count={wide}>
          Look in everything
        </Other>
      )}
      <li>
        <button type="button" className="row-act" data-line disabled={!online} onClick={onKeep}>
          <small>⌘ Enter</small>
          <b>Keep {asked} as a new note</b>
        </button>
      </li>
    </ol>
  );
}

function Hide({ name }: { readonly name: string }) {
  const navigate = useNavigate();
  return (
    <p className="other-ways">
      {name} isn't worth a page?{" "}
      <button
        type="button"
        className="quiet"
        onClick={() => {
          hideName(name);
          void navigate({ to: "/" });
          toast.success(`${name} is hidden`, {
            duration: 8000,
            action: { label: "Undo", onClick: () => showName(name) },
          });
        }}
      >
        Hide it
      </button>
    </p>
  );
}
