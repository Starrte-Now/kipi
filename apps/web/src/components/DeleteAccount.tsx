import { Link } from "@tanstack/react-router";
import { useId, useState } from "react";

import { sign } from "../approve.ts";
import { api, forgetHere, whose } from "../record.ts";

const WORDS = "delete my account";
/** What the passkey signs, as the Worker names it (apps/worker/src/account-deletion.ts). */
const ACTION = "delete-account";
const FAILED = "That didn't go through, and nothing was deleted. Check you're online and try again.";

const send = async () => {
  const res = await api("/api/account/delete", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ confirm: WORDS }),
  });
  const body: unknown = await res.json();
  const error = typeof body === "object" && body !== null && "error" in body ? body.error : undefined;
  const asks = typeof body === "object" && body !== null && "needsApproval" in body;
  return { done: res.ok, asks, error: typeof error === "string" ? error : undefined };
};

/** The one thing in Kipi that can't be undone, so it says what goes and takes both the words and a passkey. */
export function DeleteAccount() {
  const [typed, setTyped] = useState("");
  const [busy, setBusy] = useState(false);
  const [issue, setIssue] = useState<string>();
  const field = useId();
  const ready = typed.trim().toLowerCase() === WORDS;

  const stay = (why: string) => {
    setBusy(false);
    setIssue(why);
  };
  const remove = async () => {
    setBusy(true);
    setIssue(undefined);
    try {
      // What stands in the way, such as a company or a plan, is said before a passkey is asked for.
      let sent = await send();
      if (sent.asks) {
        const signed = await sign(ACTION);
        if ("error" in signed) return stay(signed.error);
        sent = await send();
      }
      if (!sent.done) return stay(sent.error ?? FAILED);
    } catch {
      return stay(FAILED);
    }
    // It's gone by now, whatever happens below. Another account on this browser keeps its own copy.
    const user = whose();
    const cleared =
      user !== undefined &&
      (await forgetHere(user).then(
        () => true,
        () => false,
      ));
    const next = await globalThis.kipiAuth?.leave(user).catch(() => undefined);
    if (cleared) location.replace(next ?? "/sign-in");
    else
      setIssue(
        "Your account is deleted, but its copy on this device wasn't cleared. Clear this site's data in your browser.",
      );
  };

  return (
    <section className="access">
      <h1>Delete your account</h1>
      <p className="muted">This can't be undone.</p>
      <ul>
        <li>
          <span>
            Your notes and files
            <small>All of them, passports included.</small>
          </span>
        </li>
        <li>
          <span>
            Every AI and laptop
            <small>Cut off at once. Copies already on your laptop stay there.</small>
          </span>
        </li>
        <li>
          <span>
            Your sign-in
            <small>Email, Google and passkeys.</small>
          </span>
        </li>
      </ul>
      <p className="muted">
        <Link to="/backup">Download a backup first</Link>. If you added a passkey in the last day, deleting
        waits a day after that.
      </p>
      <label htmlFor={field}>
        Type <strong>{WORDS}</strong>
      </label>
      <input
        id={field}
        value={typed}
        autoComplete="off"
        autoCapitalize="none"
        spellCheck={false}
        disabled={busy}
        onChange={(event) => setTyped(event.target.value)}
      />
      <button type="button" className="danger" disabled={busy || !ready} onClick={() => void remove()}>
        Delete with your passkey
      </button>
      {issue && (
        <p className="error small" role="alert">
          {issue}
        </p>
      )}
    </section>
  );
}
