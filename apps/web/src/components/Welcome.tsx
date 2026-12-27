import { PROGRAMS } from "@kipi/core";
import { Link } from "@tanstack/react-router";
import { useEffect } from "react";

import { putOff, usePutOff } from "../offer.ts";
import type { Ai } from "../offer.ts";
import { track } from "../usage.ts";
import { AddFile } from "./AddFile.tsx";
import { Clear } from "./Clear.tsx";
import { Say } from "./Say.tsx";

/** A record with nothing in it yet: what they're applying for, since that says what to keep. */
export function Welcome() {
  return (
    <Clear title="What are you applying for?">
      <Say>See what it asks for, and what you already have.</Say>
      <ul className="programs">
        {PROGRAMS.map(({ id, title, closes }) => (
          <li key={id}>
            <span>
              {title}
              <small>Closes {closes}</small>
            </span>
            <Link
              to="/start/$programId"
              params={{ programId: id }}
              className="add-file"
              aria-label={`Start ${title}`}
            >
              Start
            </Link>
          </li>
        ))}
        <li>
          <span>
            Something else
            <small>Another program, a visa or a job</small>
          </span>
          <Link
            to="/new"
            search={{ kind: "Application" }}
            className="add-file quiet"
            aria-label="Add something else"
          >
            Add
          </Link>
        </li>
      </ul>
      <div className="welcome-acts">
        <AddFile />
        <Link to="/new" className="add-file quiet">
          Write something down
        </Link>
      </div>
      <p className="muted">
        Already use Claude? <a href="/account#connect-agent">Start there with your CV</a>.
      </p>
    </Clear>
  );
}

/** Offered once there is something to ask about, and gone once an AI has read it. Settings has it for good. */
export function ConnectOffer({ ai }: { readonly ai: Ai }) {
  const connected = ai?.connected;
  const later = usePutOff();
  // Where setup stands, each time it moves, so the team sees where people stop.
  useEffect(() => {
    if (connected !== undefined) track("steps", { done: connected ? "add,connect" : "add" });
  }, [connected]);
  if (connected !== false || later) return null;
  return (
    <section className="connect-offer" aria-labelledby="connect-offer">
      <h2 id="connect-offer">Let Claude use it.</h2>
      <p>
        Ask “What have I worked on?” in Claude and it answers from your record. It sees only what you choose.
      </p>
      <div className="welcome-acts">
        <a href="/account#with-claude" className="button">
          Connect Claude
        </a>
        <a href="/account#connect-agent" className="button quiet">
          Another AI
        </a>
        <button type="button" className="ghost" onClick={putOff}>
          Later
        </button>
      </div>
      <details>
        <summary>What will it see?</summary>
        <p>
          Nothing until you pick notes for it. Grades, scores and IDs stay hidden until you allow them with
          your passkey, and so do saved passwords.
        </p>
      </details>
    </section>
  );
}
