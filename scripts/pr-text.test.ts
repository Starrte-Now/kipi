import { expect, it } from "vite-plus/test";

import { problems, screensIn } from "./pr-text.ts";

it("takes a conventional title and a person's co-author line", () => {
  const body = "Closes #12\n\nCo-authored-by: Nadia Karim <nadia.karim@example.edu>";
  expect(problems({ title: "fix(sync): retries no longer double-apply", body })).toEqual([]);
  expect(problems({ title: "feat!: one record per person", body: "The Claude Code hook reads it." })).toEqual(
    [],
  );
});

it("refuses any other title", () => {
  expect(problems({ title: "Update stuff", body: "" })).toHaveLength(1);
  expect(problems({ title: "fix(sync):", body: "" })).toHaveLength(1);
});

it.each([
  "Co-Authored-By: Claude <noreply@example.com>",
  "🤖 Generated with [Claude Code](https://example.com)",
  "https://claude.ai/code/session_01",
])("refuses credit to an AI tool: %s", (line) => {
  expect(problems({ body: `Why it changed.\n\n${line}\n` })).toHaveLength(1);
});

/** What `git diff -U0` says of one file. */
const changed = (path: string, ...lines: ReadonlyArray<string>) =>
  [`diff --git a/${path} b/${path}`, `--- a/${path}`, `+++ b/${path}`, "@@ -1 +1 @@", ...lines, ""].join(
    "\n",
  );
const CARD = "apps/web/src/components/Card.tsx";

it.each([
  ["a component's markup", changed(CARD, "-  <p>{name}</p>", "+  <h2>{name}</h2>")],
  ["a component's class", changed(CARD, '+  className={busy ? "quiet" : "loud"}')],
  ["a sentence a page says", changed(CARD, "+      : `Approved. Go back to ${from}.`;")],
  ["a sentence on its own line", changed(CARD, "+          Nothing waits for you.")],
  [
    "a component that is gone",
    changed(CARD, "-  return <p>Hello</p>;").replace(`+++ b/${CARD}`, "+++ /dev/null"),
  ],
  ["a stylesheet", changed("apps/web/src/look.css", "+  gap: 8px;")],
  ["the public site", changed("apps/marketing/src/pages/use-cases/[slug].astro", "+const wide = true;")],
  ["the file reader", changed("packages/render/src/table.tsx", "+  <td>{cell}</td>")],
  ["the extension", changed("apps/extension/popup.html", "+<p>Fill</p>")],
  ["a sign-in page's markup", changed("apps/worker/src/auth/pages.ts", '+  body: `<p class="note">`,')],
  ["a sign-in page's style", changed("apps/worker/src/auth/pages.ts", "+.lead{color:var(--muted)}")],
  [
    "a picture",
    "diff --git a/apps/web/public/favicon.png b/apps/web/public/favicon.png\nBinary files a/x and b/x differ\n",
  ],
])("sees that %s changes a screen", (_, diff) => {
  expect(screensIn(diff)).toHaveLength(1);
});

it.each([
  ["what a press does", changed(CARD, "-    forget();", "+    forgetLink();", "+    void load<Claim>(id);")],
  ["an import", changed(CARD, '+import { linkHere } from "../invite.ts";')],
  ["a comment", changed(CARD, '+  // A <p> that says "Not yet here" waits.', "+ * Shows <b>one</b> card.")],
  ["a component's test", changed("apps/web/src/components/Card.browser.test.tsx", "+  <Card />")],
  ["a test's page", changed("apps/web/test/shell.tear.tsx", "+  <Shell />")],
  ["pure logic", changed("apps/web/src/record.ts", '+  const said = "Nothing is here";')],
  ["the server", changed("apps/worker/src/index.ts", '+  return "<p>Hello</p>";')],
  [
    "a file that only moved",
    `diff --git a/apps/web/src/Card.tsx b/${CARD}\nsimilarity index 100%\nrename from apps/web/src/Card.tsx\n`,
  ],
])("sees no screen change in %s", (_, diff) => {
  expect(screensIn(diff)).toEqual([]);
});

const proof = (text: string) =>
  `## Change\n\nBefore and after lunch.\n\n## Proof\n\n${text}\n\n- [ ] No real personal data\n`;
const shown = (body: string) => problems({ title: "feat(web): a card", body, screens: [CARD] });

it.each([
  ["a picture of both", "![Home before and after](https://example.com/1.png)"],
  [
    "a picture for each",
    "Before:\n\n![Home](https://example.com/1.png)\n\nAfter:\n\n![Home](https://example.com/2.png)",
  ],
  [
    "two in a table",
    "| Before | After |\n| --- | --- |\n| ![](https://example.com/1.png) | ![](https://example.com/2.png) |",
  ],
  [
    "sized pictures under one line",
    'Home, before and after:\n\n<img src="https://example.com/1.png" width="260">',
  ],
  ["an uploaded recording", "Before and after:\n\nhttps://github.com/user-attachments/assets/6691cec0-e42d"],
  ["a linked recording", "[Before and after](https://example.com/a.mp4)"],
  ["a new screen", "Before: there was no such page.\n\nAfter:\n\n![The page](https://example.com/1.png)"],
  ["no visible change", "- 12 tests pass.\n- Nothing looks different."],
])("takes a screen change with %s", (_, text) => {
  expect(shown(proof(text))).toEqual([]);
});

it.each([
  ["no picture", proof("It failed before and passes after.")],
  [
    "only how it looks now",
    proof("- It failed before.\n- It passes after.\n\nHome:\n\n![Home](https://example.com/1.png)"),
  ],
  [
    "pictures under another heading",
    `![Before and after](https://example.com/1.png)\n\n${proof("12 tests pass.")}`,
  ],
  [
    "only the template's hint",
    proof("<!-- UI: before and after screenshots, or write:\nNothing looks different. -->"),
  ],
  ["a hint nobody closed", proof("<!-- ![Before and after](https://example.com/1.png)")],
  ["half an answer", proof("Nothing looks different on a desktop.")],
  ["no proof", "It is better now."],
])("refuses a screen change with %s", (_, body) => {
  expect(shown(body)).toEqual([expect.stringContaining(CARD)]);
});

it("asks for no picture when no screen changed", () => {
  expect(problems({ title: "fix(sync): one retry", body: proof("12 tests pass."), screens: [] })).toEqual([]);
});
