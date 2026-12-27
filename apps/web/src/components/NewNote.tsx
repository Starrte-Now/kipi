import { ulid } from "@kipi/core";
import { Link, useLocation } from "@tanstack/react-router";
import { useDeferredValue, useEffect, useEffectEvent, useRef, useState } from "react";

import { Keeping, sameWords } from "../keeping.ts";
import { namesIn } from "../naming.ts";
import { useAi } from "../offer.ts";
import { reachable, useRecord } from "../record.ts";
import { useHome } from "../told.ts";
import { AddFile } from "./AddFile.tsx";
import { Back } from "./Back.tsx";
import { Sheet } from "./NotePage.tsx";
import { ANY } from "./TypeIn.tsx";
import { NotePane } from "./NotePane.tsx";

/** What couldn't be saved before the page was left, for the next blank one. */
let unsaved: Keeping["words"] | undefined;

const PAUSE_MS = 700;
const MOST = 4;

/** Where it will turn up, since there is nowhere to file it. */
function TurnsUp({ text }: { readonly text: string }) {
  const { naming } = useHome(useAi());
  const names = namesIn(naming, useDeferredValue(text)).slice(0, MOST);
  if (names.length === 0) return <>Nothing to file. It turns up wherever its words do.</>;
  return (
    <>
      It will turn up under{" "}
      {names.map(({ name }, i) => (
        <span key={name}>
          {i > 0 && (i === names.length - 1 ? " and " : ", ")}
          <Link to="/" search={{ name }}>
            {name}
          </Link>
        </span>
      ))}
      . Nothing to file.
    </>
  );
}

/** A blank page. It saves by itself as it's written, as a plain note. */
function Blank({ id }: { readonly id: string }) {
  const { client, status } = useRecord();
  const online = reachable(status);
  const [start] = useState(() => unsaved ?? { title: "", text: "" });
  const [words, setWords] = useState(start);
  const [said, setSaid] = useState<{ readonly kept?: Keeping["words"]; readonly problem?: string }>();
  const [keeping] = useState(() => new Keeping(id, start, setSaid));
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  const text = useRef<HTMLTextAreaElement>(null);

  const save = () => {
    clearTimeout(timer.current);
    if (client && online) return keeping.keep();
    return Promise.resolve(undefined);
  };
  const soon = () => {
    clearTimeout(timer.current);
    timer.current = setTimeout(() => void save(), PAUSE_MS);
  };
  const type = (next: Partial<typeof words>) => {
    const all = { ...words, ...next };
    setWords(all);
    keeping.write(all);
    clearTimeout(timer.current);
    // Its file is named after its first title, so a title still being typed waits until it's left.
    if (all.text.trim() !== "" || said?.kept) soon();
  };
  const leave = useEffectEvent(() => {
    void save().then(() => {
      unsaved = keeping.waits ? keeping.words : undefined;
    });
  });
  useEffect(() => {
    unsaved = undefined;
    const go = () => leave();
    const stay = (event: BeforeUnloadEvent) => {
      if (keeping.atRisk) event.preventDefault();
    };
    addEventListener("pagehide", go);
    addEventListener("beforeunload", stay);
    return () => {
      removeEventListener("beforeunload", stay);
      removeEventListener("pagehide", go);
      go();
    };
  }, [keeping]);
  const back = useEffectEvent(() => {
    if (keeping.waits) void save();
  });
  useEffect(() => {
    if (online) back();
  }, [online]);

  const empty = words.title.trim() === "" && words.text.trim() === "";
  return (
    <article className="note new-page">
      <header className="pane-head">
        <Back />
        <h1>
          <span className="grow" data-value={words.title || "New note"}>
            <textarea
              className="new-words"
              rows={1}
              aria-label="Title"
              placeholder="New note"
              value={words.title}
              // oxlint-disable-next-line jsx-a11y/no-autofocus -- someone who asks for a new note is about to write it.
              autoFocus
              onChange={(event) => type({ title: event.currentTarget.value.replaceAll(/\s*\n\s*/g, " ") })}
              // The text usually comes straight after, and goes with it.
              onBlur={() => {
                if (keeping.waits) soon();
              }}
              onKeyDown={(event) => {
                if (event.key !== "Enter" || event.nativeEvent.isComposing) return;
                event.preventDefault();
                text.current?.focus();
              }}
            />
          </span>
        </h1>
      </header>
      <div className="new-text">
        <span className="grow" data-value={words.text}>
          <textarea
            className="new-words"
            ref={text}
            aria-label="Text"
            placeholder="Just start writing."
            value={words.text}
            onChange={(event) => type({ text: event.currentTarget.value })}
            onBlur={() => void save()}
          />
        </span>
      </div>
      <footer className="new-foot">
        <p>
          <TurnsUp text={`${words.title}\n${words.text}`} />{" "}
          <span role="status">
            {!online
              ? empty
                ? ""
                : "You're offline. It saves once you're back, if you keep this page open."
              : (said?.problem ?? (sameWords(words, said?.kept) ? "Saved." : ""))}
          </span>
        </p>
        {empty && (
          <div className="new-instead">
            <AddFile />
            <Link to="/new" search={{ kind: ANY }} className="add-file quiet">
              Fill in a form
            </Link>
            <Link to="/lock" className="add-file quiet">
              Lock a passport or ID
            </Link>
            <Link to="/secrets" search={{ add: true }} className="add-file quiet">
              Keep a password
            </Link>
          </div>
        )}
      </footer>
    </article>
  );
}

const ids = new Map<string, string>();
/** Each press on New note is a page of its own, and coming back to one finds the note it became. */
function idAt(key: string): string {
  const id = ids.get(key) ?? ulid();
  ids.set(key, id);
  return id;
}

export function NewNote() {
  const { client } = useRecord();
  const id = useLocation({ select: ({ state }) => idAt(state.__TSR_key ?? "") });
  const [writing, setWriting] = useState(id);
  const [kept, setKept] = useState(() => client?.state.remote.has(id) ?? false);
  if (writing !== id) {
    setWriting(id);
    setKept(client?.state.remote.has(id) ?? false);
  }
  return (
    <section className="reading" data-alone>
      <Sheet>{kept ? <NotePane key={id} noteId={id} /> : <Blank key={id} id={id} />}</Sheet>
    </section>
  );
}
