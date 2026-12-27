import type { Fields, LockedDetails, LockedScan } from "@kipi/core";
import { str } from "@kipi/core";
import type { SyncClient } from "@kipi/sync";
import { ImageViewer } from "@kipi/render";
import { ArrowLeft } from "@phosphor-icons/react";
import { Link } from "@tanstack/react-router";
import { lazy, Suspense, useEffect, useLayoutEffect, useRef, useState } from "react";
import type { MouseEvent } from "react";
import { flushSync } from "react-dom";

import { letOpen, openItem } from "../lock.ts";
import type { Opened, Problem } from "../lock.ts";
import { groupLabel, plainly } from "../names.ts";
import { toast } from "../toast.tsx";
import { DeleteNote } from "./DeleteNote.tsx";
import { SyncState } from "./SyncState.tsx";

const PdfViewer = lazy(() => import("@kipi/render/pdf").then((m) => ({ default: m.PdfViewer })));

const OPEN_MS = 60_000;

const DAY = new Intl.DateTimeFormat(undefined, { dateStyle: "long" });

/** Why nothing was locked or opened, and the way on when another of their passkeys would do. */
export function LockProblem({
  problem,
  onOpeners,
}: {
  readonly problem: Problem | undefined;
  readonly onOpeners: (event: MouseEvent<HTMLButtonElement>) => void;
}) {
  if (!problem) return null;
  if (problem.kind === "failed") return <p role="alert">{problem.why}</p>;
  const [opener] = problem.openers;
  return (
    <div>
      <p role="alert">
        That passkey can't open your lock yet. Use{" "}
        {opener ? `the one you added on ${DAY.format(opener.addedAt)}` : "the one you locked it with"}. Once
        something is open, you can let the other one in too.
      </p>
      <p>
        <button type="button" onClick={onOpeners}>
          Use that one
        </button>
      </p>
      {opener && (
        <p className="muted">
          Lost it? Remove it under <a href="/account#you">Passkeys</a>. What it locked stays shut, and you
          type it in again.
        </p>
      )}
    </div>
  );
}

type State =
  | { readonly at: "closed"; readonly problem?: Problem }
  | { readonly at: "asking" }
  | { readonly at: "open"; readonly opened: Opened };

/**
 * The one owner of what a passkey opened. It lets go of it all after a minute, when the tab is hidden, and when the
 * page is left, and nothing else in the app is given any of it to keep.
 */
function useOpened(noteId: string) {
  const [state, setState] = useState<State>({ at: "closed" });
  const here = useRef(true);
  useEffect(() => {
    here.current = true;
    return () => {
      here.current = false;
    };
  }, []);
  // Before it's drawn, so it's never on the screen with nothing watching.
  useLayoutEffect(() => {
    if (state.at !== "open") return;
    const { lock } = state.opened;
    // Off the screen before the tab is: what a phone shows of its open apps is drawn as it's left.
    const close = () => flushSync(() => setState({ at: "closed" }));
    const hidden = () => {
      if (document.visibilityState === "hidden") close();
    };
    const timer = setTimeout(close, OPEN_MS);
    document.addEventListener("visibilitychange", hidden);
    addEventListener("pagehide", close);
    return () => {
      clearTimeout(timer);
      document.removeEventListener("visibilitychange", hidden);
      removeEventListener("pagehide", close);
      lock.forget();
    };
  }, [state]);
  const open = async (openers = false) => {
    setState({ at: "asking" });
    const answer = await openItem(noteId, openers).catch((): Problem => ({
      kind: "failed",
      why: "It couldn't be opened. Try again.",
    }));
    if ("kind" in answer) return setState({ at: "closed", problem: answer });
    // They left, or looked away, while the passkey was answering.
    if (here.current && document.visibilityState === "visible")
      return setState({ at: "open", opened: answer });
    answer.lock.forget();
    setState({ at: "closed" });
  };
  return { state, open: (openers?: boolean) => void open(openers), close: () => setState({ at: "closed" }) };
}

const ROWS: ReadonlyArray<readonly [keyof LockedDetails, string]> = [
  ["number", "Number"],
  ["givenNames", "Given names"],
  ["surname", "Surname"],
  ["birthDate", "Birth date"],
  ["nationality", "Nationality"],
  ["issued", "Issued"],
  ["expires", "Expires"],
];
const DATES: ReadonlySet<keyof LockedDetails> = new Set(["birthDate", "issued", "expires"]);

function Photo({ scan }: { readonly scan: LockedScan }) {
  const [url] = useState(() => URL.createObjectURL(new Blob([scan.bytes], { type: scan.type })));
  useEffect(() => () => URL.revokeObjectURL(url), [url]);
  return <ImageViewer src={url} alt="Photo page" />;
}

const Scan = ({ scan }: { readonly scan: LockedScan }) =>
  scan.type === "application/pdf" ? (
    <Suspense>
      <PdfViewer bytes={scan.bytes} />
    </Suspense>
  ) : (
    <Photo scan={scan} />
  );

function Contents({ opened, onClose }: { readonly opened: Opened; readonly onClose: () => void }) {
  const { item, lock } = opened;
  const [others, setOthers] = useState(opened.others);
  const [problem, setProblem] = useState<string>();
  const letIn = async () => {
    setProblem(undefined);
    const answer = await letOpen(lock, others).catch((): Problem => ({
      kind: "failed",
      why: "That didn't work. Try again.",
    }));
    if (!("kind" in answer)) {
      setOthers(others.filter(({ credentialId }) => credentialId !== answer.credentialId));
      return toast.success("That passkey opens it now too");
    }
    if (answer.kind === "failed") setProblem(answer.why);
  };
  return (
    <>
      <dl className="inside">
        {ROWS.map(
          ([name, label]) =>
            item.details[name] !== "" && (
              <div key={name}>
                <dt>{label}</dt>
                <dd>{DATES.has(name) ? plainly(item.details[name]) : item.details[name]}</dd>
              </div>
            ),
        )}
      </dl>
      <div className="decide">
        <button type="button" className="primary" onClick={onClose}>
          Close it
        </button>
        {others.length > 0 && (
          <button type="button" data-usage="lock-let-in" onClick={() => void letIn()}>
            Let another passkey open it
          </button>
        )}
      </div>
      {problem && <p role="alert">{problem}</p>}
      <p className="muted">It closes by itself after a minute, or when you look away from this page.</p>
      {item.scan && (
        <div className="lock-page">
          <Scan scan={item.scan} />
        </div>
      )}
    </>
  );
}

/** A locked passport's or ID's page: what Kipi knows of it, and the way to open the rest. */
export function LockedNote({
  client,
  noteId,
  data,
  online,
  onDeleted,
}: {
  readonly client: SyncClient;
  readonly noteId: string;
  readonly data: Fields;
  readonly online: boolean;
  readonly onDeleted?: () => void;
}) {
  const { state, open, close } = useOpened(noteId);
  const title = str(data["title"]) ?? "ID";
  const expires = str(data["expires"]);
  return (
    <article className="note lock">
      <header className="pane-head">
        {!onDeleted && (
          <div>
            <Link className="back" data-back to="/" hash="LockedDocument">
              <ArrowLeft size={16} weight="bold" aria-hidden />
              {groupLabel("LockedDocument")}
            </Link>
          </div>
        )}
        <h1>{title}</h1>
        <SyncState client={client} noteId={noteId} />
      </header>
      <div className="note-grid">
        <div className="note-main">
          {state.at === "open" ? (
            <Contents opened={state.opened} onClose={close} />
          ) : (
            <>
              <dl className="inside">
                <div className="lock-kept">
                  <dt>Kipi's lock</dt>
                  <dd>Kipi can't open it</dd>
                </div>
                {expires !== undefined && (
                  <div>
                    <dt>Expires</dt>
                    <dd>{plainly(expires)}</dd>
                  </div>
                )}
              </dl>
              <div className="decide">
                <button
                  type="button"
                  className="primary"
                  data-usage="lock-open"
                  disabled={!online || state.at === "asking"}
                  onClick={() => open()}
                >
                  {state.at === "asking"
                    ? "Waiting for your passkey…"
                    : online
                      ? "Open it with your passkey"
                      : "Go online to open it"}
                </button>
                <DeleteNote
                  client={client}
                  noteId={noteId}
                  title={title}
                  online={online}
                  {...(onDeleted && { onDeleted })}
                />
              </div>
              <LockProblem
                problem={state.at === "closed" ? state.problem : undefined}
                onOpeners={() => open(true)}
              />
            </>
          )}
        </div>
      </div>
    </article>
  );
}
