import { useEffect, useState } from "react";

import { sign } from "../approve.ts";
import { api } from "../record.ts";
import { Clear } from "./Clear.tsx";
import { ListLoading } from "./Loading.tsx";
import { Say } from "./Say.tsx";
import { Switch } from "./Switch.tsx";

interface View {
  readonly name: string;
  readonly sees: "all" | "some" | "nothing";
  readonly sensitive: boolean;
  readonly suggests: boolean;
}

const viewOf = (body: unknown): View | undefined =>
  typeof body === "object" &&
  body !== null &&
  "name" in body &&
  "sees" in body &&
  "sensitive" in body &&
  "suggests" in body &&
  typeof body.name === "string" &&
  (body.sees === "all" || body.sees === "some" || body.sees === "nothing") &&
  typeof body.sensitive === "boolean" &&
  typeof body.suggests === "boolean"
    ? { name: body.name, sees: body.sees, sensitive: body.sensitive, suggests: body.suggests }
    : undefined;

const said = (body: unknown, key: "error" | "challenge") => {
  const value: unknown =
    typeof body === "object" && body !== null ? Object.entries(body).find(([name]) => name === key)?.[1] : "";
  return typeof value === "string" && value !== "" ? value : undefined;
};

const FAILED = "That didn't save. Check you're online and try again.";

/** Where a chat sends the person the first time their AI needs to read: what it may see, with one passkey. */
export function Access({ connectionId }: { readonly connectionId: string }) {
  const path = `/api/connections/${connectionId}/access`;
  const [view, setView] = useState<View | null>();
  const [notes, setNotes] = useState(true);
  const [grades, setGrades] = useState(false);
  const [busy, setBusy] = useState(false);
  const [issue, setIssue] = useState<string>();
  const [done, setDone] = useState(false);
  useEffect(() => {
    void api(path)
      .then(async (res) => (res.ok ? viewOf(await res.json()) : undefined))
      .then((found) => {
        setView(found ?? null);
        setGrades(found?.sensitive ?? false);
      })
      .catch(() => setView(null));
  }, [path]);

  const send = async (challenge?: string) => {
    const res = await api(path, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ sensitive: grades, challenge }),
    });
    const body: unknown = await res.json();
    return { ok: res.ok, challenge: said(body, "challenge"), error: said(body, "error") };
  };
  const allow = async () => {
    setBusy(true);
    setIssue(undefined);
    try {
      const asked = await send();
      if (!asked.challenge) return setIssue(asked.error ?? FAILED);
      const signed = await sign(asked.challenge);
      if ("error" in signed) return setIssue(signed.error);
      const saved = await send(signed.challenge);
      if (saved.ok) setDone(true);
      else setIssue(saved.error ?? FAILED);
    } catch {
      setIssue(FAILED);
    } finally {
      setBusy(false);
    }
  };

  if (view === undefined) return <ListLoading label="Loading what it may see" />;
  if (view === null)
    return (
      <Clear title="This AI isn't connected.">
        <Say>
          It was disconnected, or the link is old. <a href="/account">See your AIs</a>.
        </Say>
      </Clear>
    );
  if (done)
    return (
      <Clear title={`${view.name} can see it now.`}>
        <Say>Go back to your chat and continue. You can change this in Settings.</Say>
      </Clear>
    );
  return (
    <section className="access">
      <h1>What may {view.name} see?</h1>
      <p className="muted">
        {view.sees === "nothing"
          ? "It sees nothing until you choose."
          : "It already sees some of your notes."}{" "}
        You can change this any time.
      </p>
      <ul>
        <li>
          <label htmlFor="access-notes">Work, projects and papers</label>
          <Switch id="access-notes" checked={notes} disabled={busy} onCheckedChange={setNotes} />
        </li>
        <li>
          <label htmlFor="access-grades">
            Grades and test scores
            <small>Most applications ask for them. Health, money and family notes come with them.</small>
          </label>
          <Switch
            id="access-grades"
            checked={notes && grades}
            disabled={busy || !notes}
            onCheckedChange={setGrades}
          />
        </li>
        <li>
          <span>
            Passwords and ID numbers
            <small>These stay hidden.</small>
          </span>
        </li>
      </ul>
      {view.suggests && <p className="muted">It can only suggest changes. You accept them.</p>}
      <button type="button" className="primary" disabled={busy || !notes} onClick={() => void allow()}>
        Allow with your passkey
      </button>
      {issue && (
        <p className="error small" role="alert">
          {issue}
        </p>
      )}
      <a className="muted" href="/account#connection-permissions">
        Pick notes one by one
      </a>
    </section>
  );
}
