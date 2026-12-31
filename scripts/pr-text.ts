#!/usr/bin/env node
import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";

const TITLE = /^(build|chore|ci|docs|feat|fix|perf|refactor|revert|test)(\([a-z\d-]+\))?!?: \S/;
const AGENT = "(?:anthropic|chatgpt|claude|codex|copilot|cursor|devin|gemini|gpt|grok|openai)";
const CREDITS = [
  new RegExp(String.raw`^\s*co-authored-by:.*\b${AGENT}\b.*$`, "im"),
  new RegExp(String.raw`^.*\bgenerated (?:with|by)\b.*\b${AGENT}\b.*$`, "im"),
  /^.*\bclaude\.ai\/code\/\S*.*$/im,
];

/** Files that only draw: any change to one is a change to a screen. */
const DRAWING =
  /^(?:apps\/(?:web|marketing|extension)|packages\/render)\/.*\.(?:css|astro|html|svg|png|jpe?g|webp)$/;
/** Files that draw and decide, where only some lines are seen. */
const MIXED =
  /^(?:apps\/web\/src|packages\/render\/src)\/(?!.*\.test\.).*\.tsx$|^apps\/worker\/src\/auth\/(?:account|pages)\.ts$/;
/** A line of those that is seen: a tag (`Array<Foo>` is not one), a class, a style, or a sentence. */
const SEEN = [
  /(?:^|[^\w.])<\/?[A-Za-z>]/,
  /\b(?:className|style)=/,
  /[{;][a-z-]+:[^\s:]/,
  /(?:^|["'`>])\s*[A-Z][\w’',.!?]* [\w$]/,
];
const COMMENT = /^\s*(?:\/\/|\/?\*|\{\/\*)/;

/** The files in a `git diff -U0` whose change can be seen on a screen. A file that only moved has no changed lines. */
export function screensIn(diff: string): Array<string> {
  return diff
    .split(/^diff --git a\/.* b\//m)
    .slice(1)
    .flatMap((file) => {
      const [path = "", ...rest] = file.split("\n");
      const lines = rest
        .slice(rest.findIndex((line) => line.startsWith("@@")))
        .filter((line) => /^[+-]/.test(line))
        .map((line) => line.slice(1));
      const seen = DRAWING.test(path)
        ? lines.length > 0 || rest.some((line) => line.startsWith("Binary files"))
        : MIXED.test(path) &&
          lines.some((line) => !COMMENT.test(line) && SEEN.some((pattern) => pattern.test(line)));
      return seen ? [path] : [];
    });
}

const PICTURE =
  /!\[[^\]]*\]\(|<(?:img|video)\b|https:\/\/\S+\.(?:gif|mov|mp4|webm)\b|https:\/\/github\.com\/user-attachments\/assets\//i;
const SAME = /(?:^[^\w\n]*|[.!?] +)nothing looks different[^\S\n]*(?:\.|$)/im;

/** Whether the Proof part shows a screen before and after, or says that it looks the same. */
function provesLook(body: string): boolean {
  // A comment nobody closed hides the rest of the page.
  const written = body.replaceAll("\r", "").replaceAll(/<!--[\s\S]*?(?:-->|$)/g, "");
  const proof = (written.split(/^## Proof[ \t]*$/im)[1] ?? "").split(/^##? /m)[0] ?? "";
  if (SAME.test(proof)) return true;
  // Tests "failed before" and "pass after" all over a Proof part, so the words count only as a picture's: in its own
  // line, in the line above it, or starting a line, like "Before: there was no such page."
  const lines = proof.split("\n").filter((line) => /\w|!\[/.test(line));
  const pictures = lines.map((line) => PICTURE.test(line));
  const labels = lines
    .filter((line, at) => pictures[at] || pictures[at + 1] || /^[\W_]*(?:before|after)\b/i.test(line))
    .join("\n");
  return pictures.includes(true) && /\bbefore\b/i.test(labels) && /\bafter\b/i.test(labels);
}

/** What is wrong with a commit's or a pull request's words. Squash merges put a PR's title and body in history. */
export function problems({
  title,
  body,
  screens = [],
}: {
  readonly title?: string;
  readonly body: string;
  readonly screens?: ReadonlyArray<string>;
}): Array<string> {
  return [
    ...(title !== undefined && !TITLE.test(title)
      ? [`"${title}" isn't a conventional title, like "fix(sync): retries no longer double-apply"`]
      : []),
    ...CREDITS.flatMap((credit) => {
      const line = credit.exec(body)?.[0].trim();
      return line ? [`credits an AI tool: "${line}"`] : [];
    }),
    ...(screens.length > 0 && !provesLook(body)
      ? [
          `Under "## Proof", show the screen before and after, in pictures or a recording, and label them "Before" and "After". For a new screen, write "Before: there was no such screen." If nothing looks different, write "Nothing looks different." on its own line. This changes ${screens.slice(0, 5).join(", ")}${screens.length > 5 ? ` and ${screens.length - 5} more` : ""}.`,
        ]
      : []),
  ];
}

/** What the pull request changes: CI checks out its merge into main, so the first parent is main without it. */
const diff = () =>
  execFileSync(
    "git",
    [
      "-c",
      "core.quotePath=false",
      "diff",
      "-U0",
      "-w",
      "-M",
      "--src-prefix=a/",
      "--dst-prefix=b/",
      "HEAD^1",
      "HEAD",
      "--",
      "apps",
      "packages",
    ],
    { encoding: "utf8", maxBuffer: 1024 ** 3 },
  );

if (import.meta.main) {
  const [file] = process.argv.slice(2);
  // The commit-msg hook passes the message's file. CI passes the pull request in the environment.
  const found = file
    ? problems({ body: readFileSync(file, "utf8") })
    : problems({
        title: process.env["PR_TITLE"] ?? "",
        body: process.env["PR_BODY"] ?? "",
        screens: screensIn(diff()),
      });
  for (const problem of found) console.error(problem);
  if (found.length > 0) process.exitCode = 1;
}
