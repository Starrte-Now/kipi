import { applicationTo, PROGRAMS, ulid } from "@kipi/core";
import type { Program } from "@kipi/core";
import { Link, useNavigate } from "@tanstack/react-router";
import { useEffect, useRef, useState } from "react";

import { ask, errorOf, jsonPost } from "../ask.ts";
import { stringField } from "../decode.ts";
import { arrival, useRecord } from "../record.ts";
import { parsedNotes } from "../review.ts";
import { Clear } from "./Clear.tsx";
import { ListLoading } from "./Loading.tsx";
import { Say } from "./Say.tsx";

/** Where a program's public page leads: the application is made once, then opens with what they have already in it. */
export function StartProgram({ programId }: { readonly programId: string }) {
  const program = PROGRAMS.find(({ id }) => id === programId);
  return program ? (
    <Starting program={program} />
  ) : (
    <Clear title="Kipi doesn't have this program yet.">
      <Say>
        <Link to="/new" search={{ kind: "Application" }}>
          Add it yourself
        </Link>
        , or paste its link to your AI and ask it to set it up in Kipi.
      </Say>
    </Clear>
  );
}

function Starting({ program }: { readonly program: Program }) {
  const { client, status } = useRecord();
  const navigate = useNavigate();
  const [issue, setIssue] = useState<string>();
  const begun = useRef(false);
  useEffect(() => {
    // Only a record that has all arrived can say whether this application is there already.
    if (status !== "live" || begun.current) return;
    begun.current = true;
    const made = applicationTo(program);
    const same = parsedNotes(client).find(
      ({ data }) =>
        data["type"] === "Application" &&
        data["title"] === made.fields.title &&
        data["deadline"] === made.fields.deadline,
    );
    const open = (noteId: string) => navigate({ to: "/n/$noteId", params: { noteId }, replace: true });
    if (same) return void open(same.id);
    const id = ulid(Date.now());
    void ask("/api/notes", jsonPost({ id, ...made }), stringField("noteId")).then(async (kept) => {
      if (kept.kind !== "ok")
        return setIssue(errorOf(kept, "That didn't save. Reload the page to try again."));
      await arrival(id);
      return open(id);
    });
  }, [client, navigate, program, status]);
  if (issue)
    return (
      <Clear title={program.title}>
        <Say>{issue}</Say>
      </Clear>
    );
  if (status === "offline")
    return (
      <Clear title={program.title}>
        <Say>Go online to start it.</Say>
      </Clear>
    );
  return <ListLoading label={`Checking what you have for ${program.title}`} />;
}
