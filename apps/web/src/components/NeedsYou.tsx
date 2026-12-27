import type { PlanItem } from "@kipi/core";
import type { SyncClient } from "@kipi/sync";
import { Link } from "@tanstack/react-router";
import type { LinkProps } from "@tanstack/react-router";

import { useWaitingPlans } from "../approve.ts";
import { useCompanies } from "../companies.ts";
import { fieldLabel, plainLine } from "../names.ts";
import { useNeeds } from "../needs.ts";
import { noteTitle, reachable, useRecord } from "../record.ts";
import type { ProposalItem } from "../record.ts";
import { wordsOf } from "../fields.ts";
import { pressingOf, refusedEdits, useWaits } from "../waits.ts";
import { linesOf } from "./Suggestions.tsx";

/** What waits, as a sentence: who or what it is, then the words that lead to it. */
interface Need {
  readonly about: string;
  readonly said: string;
  /** After the words that lead there. */
  readonly rest?: string;
  readonly link: Pick<LinkProps, "to" | "params" | "search">;
}

/** One change in a few words, so a delete never reads like an edit. */
function changeOf(client: SyncClient | undefined, items: ReadonlyArray<PlanItem> = []) {
  const [first] = items;
  if (!first || items.length > 1 || first.baseRev === 0) return "A change to your record";
  const title = plainLine(noteTitle(client, first.noteId, first.path));
  return first.patch.live?.after === false ? `Delete ${title}` : `A change to ${title}`;
}

/** "change Doors open to 4 pm in Ryokan booking?", for a suggestion that is as small as that. */
function asksFor({ kind, items }: ProposalItem, client: SyncClient | undefined): string | undefined {
  const [item] = items;
  if (!item || kind === "conflict" || items.length > 1 || item.baseRev === 0) return undefined;
  const { fields, live, body, path, class: privacy } = item.patch;
  const [only, ...others] = Object.entries(fields).filter(([name]) => name !== "id");
  if (!only || others.length > 0 || live || body || path || privacy) return undefined;
  const [name, { after }] = only;
  const value = wordsOf(name, after);
  const title = plainLine(noteTitle(client, item.noteId, item.path));
  return value === ""
    ? `clear ${fieldLabel(name)} in ${title}?`
    : `change ${fieldLabel(name)} to ${value} in ${title}?`;
}

/** The one thing someone waits on, by what it is. */
function useOnly(): Need | undefined {
  const { client, status } = useRecord();
  const { proposals, questions } = useNeeds();
  const plans = useWaitingPlans(reachable(status));
  const listed = useCompanies(reachable(status));
  if (Array.isArray(plans) && plans.length > 0)
    return {
      about: "It needs your passkey: ",
      said: changeOf(client, plans[0]?.items),
      link: { to: "/today" },
    };
  const [proposal] = proposals;
  if (proposal) {
    const change = asksFor(proposal, client);
    return {
      about:
        change !== undefined
          ? `${proposal.by} asks: `
          : proposal.kind === "conflict"
            ? "Which one stays? "
            : `${proposal.by} suggests `,
      said: change ?? linesOf(proposal, client).title,
      link: { to: "/today" },
    };
  }
  const [question] = questions;
  if (question) return { about: "A question for you: ", said: question.text, link: { to: "/today" } };
  const [refused] = refusedEdits(client);
  if (refused !== undefined)
    return {
      about: "Not saved: ",
      said: "your record turned down an edit",
      link: { to: "/n/$noteId", params: { noteId: refused } },
    };
  const invite = listed?.invites[0];
  if (invite)
    return {
      about: "You're invited to ",
      said: `join ${invite.company}`,
      link: { to: "/join", search: { invite: invite.id } },
    };
  const company = listed?.companies.find(({ waiting = 0 }) => waiting > 0);
  if (company)
    return {
      about: `${company.name} has `,
      said: company.waiting === 1 ? "a decision for an owner" : `${company.waiting} decisions for an owner`,
      link: { to: "/c/$companyId", params: { companyId: company.id } },
    };
  return undefined;
}

/**
 * Home's one sentence of it. A single thing says what it is. Several are counted, as the bar counts them, and files that
 * arrived come up once nobody waits.
 */
export function FirstNeed() {
  const only = useOnly();
  const waits = useWaits();
  const count = pressingOf(waits);
  const files = waits.find(({ key }) => key === "files");
  const first: Need | undefined =
    count > 1
      ? { about: "", said: `${count} things`, rest: " need your answer", link: { to: "/today" } }
      : count === 1
        ? only
        : files && { about: "Just arrived: ", said: files.label, link: files.link };
  if (!first) return null;
  const { about, said, rest = "", link } = first;
  return (
    <p className="needs-you" key={said}>
      {about}
      <Link {...link} className="leads" data-asks>
        {said}
      </Link>
      {rest}
      {/[.?!…]$/.test(said + rest) ? "" : "."}
    </p>
  );
}
