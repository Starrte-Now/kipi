import { isDay } from "@kipi/core";
import type { LockedDetails, LockedKind } from "@kipi/core";
import { Link, useNavigate, useRouter } from "@tanstack/react-router";
import { useEffect, useId, useState } from "react";
import type { SubmitEvent } from "react";

import { adding, MAX_BYTES } from "../adding.ts";
import { addFileTo } from "../companies.ts";
import { Locking } from "../lock.ts";
import type { Problem } from "../lock.ts";
import { plainly } from "../names.ts";
import { forgetOffered, settle, useOffered } from "../offered.ts";
import { arrival, deleteNew, reachable, refresh, useRecord } from "../record.ts";
import { toast } from "../toast.tsx";
import { useUpload } from "./AddFile.tsx";
import { Art } from "./Art.tsx";
import { LockProblem } from "./Locked.tsx";

const KINDS: ReadonlyArray<{ readonly kind: LockedKind; readonly label: string; readonly said: string }> = [
  { kind: "passport", label: "Passport", said: "passport" },
  { kind: "national-id", label: "National ID", said: "national ID" },
];
const saidOf = (kind: LockedKind) => KINDS.find((one) => one.kind === kind)?.said ?? kind;

type Name = keyof LockedDetails;
interface Asked {
  readonly name: Name;
  readonly label: string;
  readonly date?: true;
  /** Not every ID has one. A passport always does. */
  readonly maybe?: true;
}
const ASKS: ReadonlyArray<Asked> = [
  { name: "number", label: "Number" },
  { name: "givenNames", label: "Given names" },
  { name: "surname", label: "Surname" },
  { name: "birthDate", label: "Birth date", date: true },
  { name: "nationality", label: "Nationality", maybe: true },
  { name: "issued", label: "Issued", date: true, maybe: true },
  { name: "expires", label: "Expires", date: true, maybe: true },
];

/** What a browser shows again, so what was locked can be looked at. A phone turns its own kind of photo into one. */
const SCANS = ["application/pdf", "image/jpeg", "image/png", "image/webp"];

interface Wrong {
  readonly name: Name | "scan";
  readonly problem: string;
}

/** What is wrong with what was typed, in the first box that has something. */
function wrongIn(
  details: LockedDetails,
  kind: LockedKind,
  labelOf: (asked: Asked) => string,
): Wrong | undefined {
  for (const asked of ASKS) {
    const { name, date, maybe } = asked;
    const value = details[name];
    // Some people have one name only, on either line.
    const empty = value === "" && !(name === "surname" || (name === "givenNames" && details.surname !== ""));
    if (empty && !(maybe && kind === "national-id"))
      return { name, problem: `Fill in “${labelOf(asked)}” first.` };
    if (date && value !== "" && !(value.length === 10 && isDay(value)))
      return { name, problem: "Give the whole date." };
  }
  if (details.issued !== "" && details.expires !== "" && details.expires <= details.issued)
    return { name: "expires", problem: "It can't expire before it was issued." };
  return undefined;
}

function wrongWith(file: File): Wrong | undefined {
  if (!SCANS.includes(file.type))
    return { name: "scan", problem: "Pick a PDF, or a JPEG, PNG or WebP photo." };
  if (file.size > MAX_BYTES) return { name: "scan", problem: "It's too large. It can be up to 25 MB." };
  return undefined;
}

/**
 * A passport or an ID, typed once and locked on this device before anything is sent. What is typed stays in the boxes:
 * no draft, no store and no spelling service ever has it.
 */
function LockForm({
  kind,
  onLocked,
}: {
  readonly kind: LockedKind;
  readonly onLocked: (locked: Locked) => void;
}) {
  const id = useId();
  const [locking] = useState(() => new Locking());
  const [busy, setBusy] = useState<"locking" | "adding">();
  const [wrong, setWrong] = useState<Wrong>();
  const [problem, setProblem] = useState<Problem>();
  const offered = useOffered();
  const file = offered[0]?.file;
  const company = offered[0]?.company;
  const upload = useUpload();
  const router = useRouter();
  const navigate = useNavigate();
  const { client, status } = useRecord();
  const online = reachable(status);
  const labelOf = ({ name, label }: Asked) =>
    name !== "number" ? label : kind === "passport" ? "Passport number" : "ID number";
  const lock = async (form: HTMLFormElement, openers = false) => {
    const given = new FormData(form);
    const typed = (name: Name) => {
      const value = given.get(name);
      return typeof value === "string" ? value.trim() : "";
    };
    const details: LockedDetails = {
      number: typed("number"),
      givenNames: typed("givenNames"),
      surname: typed("surname"),
      birthDate: typed("birthDate"),
      nationality: typed("nationality"),
      issued: typed("issued"),
      expires: typed("expires"),
    };
    const found = wrongIn(details, kind, labelOf) ?? (file && wrongWith(file));
    setWrong(found);
    setProblem(undefined);
    if (found) return form.querySelector<HTMLElement>(`[name="${found.name}"]`)?.focus();
    setBusy("locking");
    let locked: Awaited<ReturnType<Locking["lock"]>>;
    try {
      locked = await locking.lock(
        { kind, details, file },
        async (before) => client !== undefined && deleteNew(client, before),
        openers,
      );
    } catch {
      return setProblem({ kind: "failed", why: "That didn't work, so nothing was saved. Try again." });
    } finally {
      setBusy(undefined);
    }
    if ("stopped" in locked) return setProblem(locked.stopped);
    settle();
    onLocked({ noteId: locked.noteId, kind, expires: details.expires });
  };
  const notOne = async () => {
    if (!file) return;
    settle();
    if (company) {
      setBusy("adding");
      const added = await addFileTo(company, file);
      setBusy(undefined);
      if ("error" in added) toast.error(`${file.name} wasn't added. ${added.error}`, { duration: 8000 });
      else toast.success(added.value);
      // Someone who has moved on meanwhile, or has another one waiting, stays where they are.
      if (offered.length === 1 && router.state.location.pathname === "/lock")
        await navigate({ to: "/c/$companyId", params: { companyId: company.id } });
      return;
    }
    // With another one waiting, this page stays.
    void (offered.length > 1 ? adding.add([file]).then(refresh) : upload([file], { sure: true }));
  };
  const said = (name: Wrong["name"]) =>
    wrong?.name === name && (
      <span className="error" id={`${id}-${name}-problem`} role="alert">
        {wrong.problem}
      </span>
    );
  const about = (name: Wrong["name"]) => (wrong?.name === name ? `${id}-${name}-problem` : undefined);
  return (
    <form
      noValidate
      autoComplete="off"
      onSubmit={(event: SubmitEvent<HTMLFormElement>) => {
        event.preventDefault();
        void lock(event.currentTarget);
      }}
    >
      <div className="lock-boxes">
        {ASKS.map((asked) => {
          const { name, date, maybe } = asked;
          return (
            <div key={name} className="answer" data-wide={name === "number" || undefined}>
              <label htmlFor={`${id}-${name}`}>
                {labelOf(asked)}
                {maybe && kind === "national-id" && <small> (optional)</small>}
              </label>
              <input
                id={`${id}-${name}`}
                name={name}
                type={date ? "date" : "text"}
                maxLength={date ? undefined : 200}
                autoComplete="off"
                autoCorrect="off"
                autoCapitalize="characters"
                spellCheck={false}
                aria-invalid={wrong?.name === name || undefined}
                aria-describedby={about(name)}
              />
              {said(name)}
            </div>
          );
        })}
        <div className="answer" data-wide>
          <span className="lock-label" id={`${id}-scan`}>
            Photo page<small> (optional)</small>
          </span>
          <label className="lock-scan">
            <span>{file ? file.name : "Pick a photo or a PDF"}</span>
            {file && <small>Change</small>}
            <input
              type="file"
              name="scan"
              className="sr-only"
              accept={SCANS.join(",")}
              aria-labelledby={`${id}-scan`}
              aria-invalid={wrong?.name === "scan" || undefined}
              aria-describedby={about("scan")}
              onChange={(event) => {
                const picked = event.currentTarget.files?.[0];
                event.currentTarget.value = "";
                if (!picked) return;
                settle(picked);
                setWrong(undefined);
              }}
            />
          </label>
          {said("scan")}
        </div>
      </div>
      <div className="decide">
        <button
          type="submit"
          className="primary"
          data-usage="lock-add"
          disabled={busy !== undefined || !online}
        >
          {busy === "locking"
            ? "Waiting for your passkey…"
            : busy === "adding"
              ? "Adding…"
              : online
                ? "Lock it with your passkey"
                : "Go online to lock it"}
        </button>
        {file && !busy && (
          <button type="button" className="ghost" data-usage="lock-not-one" onClick={() => void notOne()}>
            {company ? `Add it to ${company.name}` : "This file isn't a passport or ID"}
          </button>
        )}
      </div>
      {company && (
        <p className="muted small">Locked, it stays in your own record. {company.name} doesn't get it.</p>
      )}
      <LockProblem
        problem={problem}
        onOpeners={(event) => {
          const { form } = event.currentTarget;
          if (form) void lock(form, true);
        }}
      />
    </form>
  );
}

interface Locked {
  readonly noteId: string;
  readonly kind: LockedKind;
  readonly expires: string;
}

function Done({ locked, onOk }: { readonly locked: Locked; readonly onOk: () => void }) {
  const what = `it's a ${saidOf(locked.kind)}`;
  return (
    <>
      <Art of="locked" />
      <h1>Locked.</h1>
      <p>
        Only your passkey opens it.{" "}
        {locked.expires
          ? `Kipi knows two things: ${what}, and it expires on ${plainly(locked.expires)}.`
          : `Kipi knows one thing: ${what}.`}
      </p>
      <div className="decide">
        {/* oxlint-disable-next-line jsx-a11y/no-autofocus -- the form it takes the place of had the focus. */}
        <button type="button" className="primary" autoFocus onClick={onOk}>
          OK
        </button>
      </div>
      <small>If you lose every passkey, nobody can open it, Kipi included. You'd type it in again.</small>
    </>
  );
}

export function AddLocked({ kind }: { readonly kind: LockedKind }) {
  const navigate = useNavigate();
  const [locked, setLocked] = useState<Locked>();
  const waiting = useOffered().length;
  useEffect(
    () => () => {
      const left = forgetOffered();
      if (left.length > 0) toast.error("What you picked wasn't added.");
    },
    [],
  );
  if (locked)
    return (
      <section className="type-in lock">
        <Done
          locked={locked}
          onOk={() => {
            if (waiting > 0) return setLocked(undefined);
            void arrival(locked.noteId).then(() =>
              navigate({ to: "/n/$noteId", params: { noteId: locked.noteId } }),
            );
          }}
        />
      </section>
    );
  return (
    <section className="type-in lock">
      <h1>Add your {saidOf(kind)}</h1>
      <p>Type it once. Kipi doesn't scan or read the photo.</p>
      <nav aria-label="What it is" className="type-in-kinds">
        {KINDS.map((one) => (
          <Link
            key={one.kind}
            to="/lock"
            search={{ kind: one.kind }}
            replace
            aria-current={one.kind === kind ? "page" : undefined}
          >
            {one.label}
          </Link>
        ))}
      </nav>
      <LockForm kind={kind} onLocked={setLocked} />
    </section>
  );
}
