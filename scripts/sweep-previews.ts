#!/usr/bin/env node
// Destroys previews whose PR closed but whose stage is still up. preview-cleanup.yml does this as each PR closes, but
// GitHub starts no pull_request workflow for a PR with a merge conflict, and each stage left holds a Neon branch.
import * as S from "effect/Schema";
import { spawnSync } from "node:child_process";
import { parseArgs } from "node:util";

/** The PR numbers of the previews in what `alchemy state ls kipi` prints. Never prod or a personal stage. */
export const previews = (listing: string) =>
  [...listing.matchAll(/^kipi\/pr-(\d+)\/\s*$/gm)].map((match) => Number(match[1]));

const PullRequest = S.Struct({ state: S.String, closedAt: S.NullOr(S.String) });
type PullRequest = typeof PullRequest.Type;

/** Longer than a deploy or a cleanup takes, so the sweep never works on a stage at the same time as one. */
const SETTLED_MS = 60 * 60 * 1000;

export const leftOver = ({ state, closedAt }: PullRequest, now: number) =>
  (state === "CLOSED" || state === "MERGED") && closedAt !== null && now - Date.parse(closedAt) > SETTLED_MS;

const output = (command: string, args: Array<string>) => {
  const out = spawnSync(command, args, { encoding: "utf8" });
  if (out.status !== 0)
    throw new Error(
      `${command} ${args.join(" ")} failed: ${out.error?.message ?? (out.stderr || out.stdout).trim()}`,
    );
  return out.stdout;
};

const ALCHEMY = "node_modules/.bin/alchemy";

function main() {
  const { values } = parseArgs({ options: { "dry-run": { type: "boolean", default: false } } });
  const listing = output(ALCHEMY, ["state", "ls", "kipi", "--no-input"]);
  for (const number of previews(listing)) {
    const stage = `pr-${number}`;
    try {
      const pr = S.decodeSync(S.fromJsonString(PullRequest))(
        output("gh", ["pr", "view", String(number), "--json", "state,closedAt"]),
      );
      if (!leftOver(pr, Date.now())) {
        console.log(`${stage}: kept (${pr.state.toLowerCase()})`);
        continue;
      }
      if (!values["dry-run"]) output(ALCHEMY, ["destroy", "--stage", stage, "--yes", "--no-input"]);
      console.log(`${stage}: ${values["dry-run"] ? "would be destroyed" : "destroyed"}`);
    } catch (error) {
      console.error(`${stage}: ${error instanceof Error ? error.message : String(error)}`);
      process.exitCode = 1;
    }
  }
}

if (import.meta.main) main();
