import type { RouterHistory } from "@tanstack/react-router";
import { beforeEach, expect, it, onTestFinished, vi } from "vite-plus/test";
import { page, userEvent } from "vite-plus/test/browser";

import { render } from "../../test/render.tsx";
import { IELTS_2025, IELTS_2026, tab } from "../../test/tab.ts";
import { placeIn } from "../place.ts";
import { useRecord } from "../record.ts";
import { Overview } from "./Overview.tsx";
import { titleTransition } from "./Rows.tsx";
import "../styles.css";
import "../look.css";

vi.mock(import("../record.ts"), async (original) => ({
  ...(await original()),
  useRecord: vi.fn(),
}));

const piano = (id: string, path: string, title: string, extra = "") => ({
  id,
  path,
  raw: `---\nid: ${id}\ntype: Fact\ntitle: ${title}\ntags: [music]\n${extra}---\nPassed the piano exam with distinction.\n`,
});

function withNotes(...notes: ReadonlyArray<ReturnType<typeof piano>>) {
  const { client } = tab(...notes);
  vi.mocked(useRecord).mockReturnValue({
    client,
    status: "live",
    manifest: null,
    files: [],
    filesLoaded: true,
    schemaLoaded: true,
    proposals: [],
  });
}

/** The record laid out in years, one step in from Home. */
async function timeline() {
  const screen = await render(<Overview />);
  await screen.router.navigate({ to: "/", search: { view: "timeline" } });
  return screen;
}

beforeEach(() => {
  localStorage.clear();
});

it("says something under the title only when a value looks wrong", async () => {
  const role = "01M6AR0000000000000000000R";
  const dated = (end: string) => ({
    id: role,
    path: "facts/role.md",
    raw: `---\nid: ${role}\ntype: Role\ntitle: Pianist\nstart: 2024-01-01\nend: ${end}\n---\n`,
  });
  withNotes(dated("2025-01-01"));
  await using screen = await render(<Overview />);
  await expect.element(screen.getByRole("link", { name: /Pianist/ }).first()).toBeVisible();
  await expect.element(screen.getByText(/looks wrong/)).not.toBeInTheDocument();
  withNotes(dated("2020-01-01"));
  await screen.rerender(<Overview />);
  await expect
    .element(screen.getByRole("link", { name: "1 value looks wrong" }))
    .toHaveAttribute("href", "/today");
});

const id = (n: number) => `01M6AFACT0PIAN0GRADE${String(n).padStart(2, "0")}NNNN`;

/** Eight days of somebody's, with a few people and places in them. */
const DAYS = [
  ["Flight to Osaka", "Aiko has the window seat."],
  ["Ryokan booking", "Two nights in Kyoto. Aiko asked for it."],
  ["The garden", "In Kyoto, with Aiko. The broken lock is fixed."],
  ["Lab", "Then Farid called."],
  ["Broken lock", "Farid has a spare."],
  ["A lock, not broken", "It only sticks."],
  ["Bread", "Flour, salt and water."],
  ["Running", "Ten kilometres."],
].map(([title = "", text = ""], n) => ({
  id: id(n),
  path: `facts/${n}.md`,
  raw: `---\nid: ${id(n)}\ntype: Fact\ntitle: ${title}\n---\n${text}\n`,
}));
const notes = (screen: Awaited<ReturnType<typeof render>>) => screen.getByRole("region", { name: "Notes" });
const titles = (screen: Awaited<ReturnType<typeof render>>) =>
  [...notes(screen).element().querySelectorAll('a[href^="/n/"] b')].map((title) => title.textContent);
const goBack = ({ router }: Awaited<ReturnType<typeof render>>) => {
  const history: RouterHistory = router.history;
  history.back();
};
const searchOf = ({ router }: Awaited<ReturnType<typeof render>>) => placeIn(router.state.location.search);
const ask = (screen: Awaited<ReturnType<typeof render>>) =>
  screen.getByRole("textbox", { name: "What do you need?" });

it("lists every note, and goes from a name to its notes, to two names at once, and back out", async () => {
  await page.viewport(1280, 800);
  withNotes(...DAYS);
  await using screen = await render(<Overview />);
  await expect.element(screen.getByText(/^Your notes keep coming back to/)).toBeVisible();
  expect(titles(screen)).toHaveLength(8);
  await screen.getByRole("link", { name: "Aiko, 3 notes" }).click();
  await expect.element(screen.getByRole("heading", { level: 1, name: "Aiko" })).toBeVisible();
  expect(titles(screen).toSorted()).toEqual(["Flight to Osaka", "Ryokan booking", "The garden"]);
  // Two of the three speak of Kyoto too.
  await screen.getByRole("link", { name: "Kyoto, 2 notes" }).click();
  await expect.element(screen.getByRole("heading", { level: 1, name: "Aiko and Kyoto" })).toBeVisible();
  expect(titles(screen).toSorted()).toEqual(["Ryokan booking", "The garden"]);
  await screen.getByRole("link", { name: "Kyoto", exact: true }).click();
  await expect.element(screen.getByRole("heading", { level: 1, name: "Kyoto" })).toBeVisible();
});

it("steps the other notes back while a name is pointed at", async () => {
  await page.viewport(1280, 800);
  withNotes(...DAYS);
  await using screen = await render(<Overview />);
  const back = () => screen.container.querySelectorAll(".ledger [data-aside]").length;
  await screen.getByRole("link", { name: "Aiko, 3 notes" }).hover();
  await expect.poll(back).toBe(5);
  await ask(screen).hover();
  await expect.poll(back).toBe(0);
});

it("answers in place as it's typed: the words side by side, and the rest one press on", async () => {
  await page.viewport(1280, 800);
  withNotes(...DAYS);
  await using screen = await render(<Overview />);
  await ask(screen).fill("broken lock");
  await expect.element(screen.getByText("2 notes mention “broken lock”.")).toBeVisible();
  expect(titles(screen).toSorted()).toEqual(["Broken lock", "The garden"]);
  await expect.element(notes(screen).getByText("broken lock", { exact: true })).toBeVisible();
  expect(searchOf(screen)).toEqual({ q: "broken lock" });
  await screen.getByRole("link", { name: /in any order/ }).click();
  await expect.element(screen.getByText("3 notes have the words “broken lock”.")).toBeVisible();
  // Its own words again as soon as it changes.
  await ask(screen).fill("broken");
  await expect.poll(() => searchOf(screen)).toEqual({ q: "broken" });
  await userEvent.keyboard("{Escape}");
  await expect.poll(() => titles(screen).length).toBe(8);
  await expect.element(ask(screen)).toHaveValue("");
  await expect.element(ask(screen)).toHaveFocus();
});

it("keeps the line in sight on a phone while its answers come and go", async () => {
  await page.viewport(390, 844);
  withNotes(...DAYS, ...DAYS.map((day, n) => ({ ...day, id: id(n + 20), path: `facts/more-${n}.md` })));
  await using screen = await render(<Overview />);
  const top = () => ask(screen).element().getBoundingClientRect().top;
  for (const text of ["a", "aiko", "zz", "e"]) {
    await ask(screen).fill(text);
    await expect.poll(() => searchOf(screen)).toEqual({ q: text });
    // Under the bar, which is 64 high.
    expect(top()).toBeGreaterThanOrEqual(64);
    expect(top()).toBeLessThan(500);
  }
});

it("opens the first note at Enter however soon it comes, and leaves the search to go back to", async () => {
  withNotes(...DAYS);
  await using screen = await render(<Overview />);
  await ask(screen).click();
  await userEvent.keyboard("bread{Enter}");
  await expect.poll(() => screen.router.state.location.pathname).toBe(`/n/${id(6)}`);
  goBack(screen);
  await expect.poll(() => searchOf(screen)).toEqual({ q: "bread" });
});

it("offers a name that is typed, a page of Kipi's, and to keep what nothing says", async () => {
  withNotes(...DAYS);
  await using screen = await render(<Overview />);
  await ask(screen).fill("aiko");
  await expect
    .element(screen.getByRole("list", { name: "Names" }).getByRole("link", { name: /Aiko/ }))
    .toHaveAttribute("href", "/?name=Aiko");
  await ask(screen).fill("passwords");
  await expect
    .element(screen.getByRole("region", { name: "In Kipi" }).getByRole("link", { name: /Passwords and IDs/ }))
    .toHaveAttribute("href", "/secrets");
  await expect.element(screen.getByText("Nothing mentions “passwords” yet.")).toBeVisible();
  await expect.element(screen.getByRole("button", { name: /Keep “passwords” as a new note/ })).toBeEnabled();
});

const kept = (n: number, type: string, title: string) => ({
  id: id(n),
  path: `kept/${n}.md`,
  raw: `---\nid: ${id(n)}\ntype: ${type}\ntitle: ${title}\n---\n`,
});

it("finds nothing of the questions agents asked, and all of what else is kept", async () => {
  withNotes(
    kept(1, "Question", "Which piano centre?"),
    kept(2, "Fact", "Piano"),
    kept(3, "Diary", "Piano day"),
  );
  await using screen = await render(<Overview />);
  await expect.poll(() => titles(screen)).toEqual(["Piano"]);
  await ask(screen).fill("piano");
  await expect.poll(() => titles(screen).toSorted()).toEqual(["Piano", "Piano day"]);
});

it("finds a page inside a file, and opens it there without the words in its address", async () => {
  withNotes(...DAYS);
  const sha256 = "d".repeat(64);
  vi.mocked(useRecord).mockReturnValue({
    ...vi.mocked(useRecord)(),
    files: [
      {
        sha256,
        mime: "application/pdf",
        bytes: 1,
        path: "files/transcript.pdf",
        name: "transcript.pdf",
        class: "unclassified",
        kind: "transcript",
        confirmed: true,
        checks: "unreadable",
        findings: [],
        shared: false,
        text: "searched",
      },
    ],
  });
  const fetched = vi.spyOn(globalThis, "fetch");
  onTestFinished(() => fetched.mockRestore());
  fetched.mockImplementation(async (url) =>
    url === "/api/files/find"
      ? Response.json({
          found: [{ sha256, page: 3, line: { before: "", said: "Cumulative", after: " 3.91" } }],
        })
      : Response.json({}, { status: 404 }),
  );
  await using screen = await render(<Overview />);
  await ask(screen).fill("cumulative");
  const files = screen.getByRole("region", { name: "Inside your files" });
  await expect.element(files.getByRole("button", { name: /Search 1 private file too/ })).toBeVisible();
  await files.getByRole("link", { name: /Page 3/ }).click();
  await expect.poll(() => screen.router.state.location.pathname).toBe(`/files/${sha256}`);
  expect(screen.router.state.location.href).not.toContain("cumulative");
  expect(screen.router.state.location.state.asked).toEqual({ text: "cumulative", page: 3 });
});

it("hides a name that isn't one, keeps no word of it on the device, and brings it back", async () => {
  withNotes(...DAYS);
  await using screen = await render(<Overview />);
  await screen.getByRole("link", { name: "Farid, 2 notes" }).click();
  await screen.getByRole("button", { name: "Hide it" }).click();
  await expect.element(ask(screen)).toBeVisible();
  await expect.element(screen.getByRole("link", { name: "Farid, 2 notes" })).not.toBeInTheDocument();
  expect(JSON.stringify(Object.entries(localStorage))).not.toMatch(/farid/i);
  await screen.getByRole("link", { name: /^Browse/ }).click();
  await screen.getByRole("button", { name: "Show Farid again" }).click();
  await expect.element(screen.getByRole("link", { name: "Farid, 2 notes" })).toBeVisible();
  await screen.getByRole("textbox", { name: "Find a name" }).fill("zz");
  await expect
    .element(screen.getByRole("link", { name: "Look in the notes instead" }))
    .toHaveAttribute("href", "/?q=zz");
});

it("shows a long list a part at a time, and as far as it was opened when someone comes back", async () => {
  await page.viewport(1280, 800);
  withNotes(
    ...Array.from({ length: 75 }, (_, n) => {
      const one = `01M6AFACT0PIAN0GRADE${String(n).padStart(3, "0")}NNN`;
      return piano(one, `facts/long-${n}.md`, `Piece ${n}`);
    }),
  );
  await using screen = await render(<Overview />);
  await expect.poll(() => titles(screen).length).toBe(60);
  await screen.getByRole("button", { name: "15 older" }).click();
  await expect.poll(() => titles(screen).length).toBe(75);
  await screen.router.navigate({ to: "/", search: { view: "folders" } });
  await expect.element(screen.getByRole("heading", { level: 1, name: "Folders" })).toBeVisible();
  goBack(screen);
  await expect.poll(() => titles(screen).length).toBe(75);
});

it("says a note was replaced, and never hands over what it says", async () => {
  await page.viewport(1280, 800);
  withNotes(IELTS_2025, IELTS_2026);
  await using screen = await render(<Overview />);
  await expect.element(notes(screen).getByText("Replaced.")).toBeVisible();
  const hands = screen.getByRole("list", { name: "Ready to copy" });
  await expect.element(hands.getByText("8.0")).toBeVisible();
  await expect.element(hands.getByText("7.0")).not.toBeInTheDocument();
});

const wide = () => document.documentElement.scrollWidth;
it("stays inside a small phone, whatever a name or a title is", async () => {
  await page.viewport(320, 700);
  const long = "Donaudampfschifffahrtsgesellschaftskapitänswitwe";
  withNotes(...[1, 2, 3].map((n) => piano(id(n), `facts/${n}.md`, `${long} ${n}`)), ...DAYS.slice(4));
  await using screen = await render(<Overview />);
  await expect.element(ask(screen)).toBeVisible();
  expect(wide()).toBeLessThanOrEqual(320);
  await screen.router.navigate({ to: "/", search: { name: long } });
  await expect.element(screen.getByRole("heading", { level: 1, name: long })).toBeVisible();
  expect(wide()).toBeLessThanOrEqual(320);
});

it("shows the folders on a page of their own", async () => {
  withNotes(piano(id(1), "facts/music/one.md", "Piece one"));
  await using screen = await render(<Overview />);
  await screen.getByRole("link", { name: "folders" }).click();
  await expect.element(screen.getByRole("heading", { level: 1, name: "Folders" })).toBeVisible();
  await expect.element(screen.getByRole("treeitem", { name: "Piece one" })).toBeVisible();
});

it("opens a year of the timeline, and goes to a dot's note", async () => {
  await page.viewport(1280, 800);
  const role = "01M6AR0000000000000000000R";
  withNotes(
    {
      id: role,
      path: "facts/role.md",
      raw: `---\nid: ${role}\ntype: Role\ntitle: Pianist\norg: Northvale Hall\nstart: 2025-03\ncurrent: true\n---\n`,
    },
    piano(id(1), "facts/one.md", "Grade 6 piano", "date: 2024-03-02\n"),
    piano(id(2), "facts/two.md", "Grade 7 piano", "date: 2024-06-02\n"),
    piano(id(3), "facts/three.md", "Northvale Festival prize for young musicians", 'date: "2025"\n'),
  );
  await using screen = await timeline();
  const years = screen.getByRole("region", { name: "Your years" });
  await expect.element(years.getByRole("link", { name: /^Pianist, Northvale Hall/ })).toBeVisible();
  // A folded year is a pile, and pressing it is a way in.
  await expect.element(years.getByRole("link", { name: /^Grade 7/ })).not.toBeInTheDocument();
  const prize = years.getByRole("link", {
    name: "Northvale Festival prize for young musicians, Facts, 2025",
  });
  await expect.element(prize).toHaveAttribute("data-as", "year");
  await years.getByRole("button", { name: "Facts in 2024: 2" }).click();
  // A band that becomes a dot is swapped for it. Shrinking into it drew a squashed oval on the way.
  await expect.element(prize).toHaveAttribute("data-as", "dot");
  expect(prize.element().getBoundingClientRect().width).toBeLessThan(20);
  await expect
    .element(years.getByRole("button", { name: "2024", exact: true }))
    .toHaveAttribute("aria-pressed", "true");
  await years.getByRole("link", { name: "Grade 7 piano, Facts, 2 June 2024" }).click();
  await expect.poll(() => screen.router.state.location.pathname).toBe(`/n/${id(2)}`);
});

it("keeps a long timeline short, with the places left longest ago a press away", async () => {
  await page.viewport(1280, 800);
  withNotes(
    ...Array.from({ length: 11 }, (_, n) => {
      const role = `01M6AR00000000000000000${String(n).padStart(2, "0")}R`;
      return {
        id: role,
        path: `facts/role-${n}.md`,
        raw: `---\nid: ${role}\ntype: Role\ntitle: Pianist\norg: Hall ${n}\nstart: ${2010 + n}-02\nend: ${2010 + n}-11\n---\n`,
      };
    }),
  );
  await using screen = await timeline();
  const years = screen.getByRole("region", { name: "Your years" });
  const rows = () => years.element().querySelectorAll("li").length;
  await expect.element(years.getByText("Hall 10", { exact: true })).toBeVisible();
  await expect.element(years.getByText("Hall 2", { exact: true })).not.toBeInTheDocument();
  expect(rows()).toBe(8);
  await years.getByRole("button", { name: "Show all of it" }).click();
  await expect.element(years.getByText("Hall 0", { exact: true })).toBeVisible();
  expect(rows()).toBe(11);
  await years.getByRole("button", { name: "Show fewer" }).click();
  await expect.poll(rows).toBe(8);
});

it("turns the years of a phone's timeline, and comes back to the one a note was opened from", async () => {
  await page.viewport(390, 800);
  const role = "01M6AR0000000000000000000R";
  withNotes(
    {
      id: role,
      path: "facts/role.md",
      raw: `---\nid: ${role}\ntype: Role\ntitle: Pianist\norg: Northvale Hall\nstart: 2025-03\ncurrent: true\n---\n`,
    },
    ...Array.from({ length: 7 }, (_, n) =>
      piano(id(n), `facts/${n}.md`, `Grade ${n} piano`, `date: 2024-0${n + 1}-02\n`),
    ),
  );
  {
    await using screen = await timeline();
    const years = screen.getByRole("region", { name: "Your years" });
    const hall = years.getByRole("link", { name: /^Pianist, Northvale Hall/ });
    await expect.element(hall).toBeVisible();
    await years.getByRole("button", { name: "The year before" }).click();
    await expect.element(years.getByRole("heading", { name: "2024" })).toBeVisible();
    await expect.element(years.getByRole("button", { name: "The year before" })).toBeDisabled();
    await expect.element(hall).not.toBeInTheDocument();
    await years.getByRole("button", { name: "Name all 7" }).click();
    await expect.element(years.getByRole("link", { name: "2 Jul Grade 6 piano" })).toBeVisible();
    await expect.element(years.getByRole("link", { name: "2 Jan Grade 0 piano" })).toBeVisible();
    expect(document.documentElement.scrollWidth).toBeLessThanOrEqual(390);
  }
  await using screen = await timeline();
  const years = screen.getByRole("region", { name: "Your years" });
  await expect.element(years.getByRole("heading", { name: "2024" })).toBeVisible();
  await expect.element(years.getByRole("link", { name: "2 Jan Grade 0 piano" })).toBeVisible();
  // A swipe is a scroll: the year it lands on is the one that opens.
  years.element().querySelector(".year-turn")?.scrollBy({ left: 9999, behavior: "instant" });
  await expect.element(years.getByRole("link", { name: /^Pianist, Northvale Hall/ })).toBeVisible();
});

const named = (container: HTMLElement) =>
  [...container.querySelectorAll<HTMLElement>(".ledger b")]
    .map((title) => title.style.viewTransitionName)
    .filter(Boolean);

it("names only the title that travels, whichever way it goes", async () => {
  const seven = piano("01M6AFACT0PIAN0GRADE7NNNNN", "facts/piano-grade-7.md", "Grade 7 piano");
  const eight = piano("01M6AFACT0PIAN0GRADE8NNNNN", "facts/piano-grade-8.md", "Grade 8 piano");
  withNotes(seven, eight);
  {
    await using screen = await render(<Overview />);
    await expect.element(screen.getByRole("link", { name: /Grade 7 piano/ }).last()).toBeVisible();
    expect(named(screen.container)).toEqual([]);
    await screen.router.navigate({ to: `/n/${seven.id}` });
    await expect.poll(() => named(screen.container)).toEqual([`n${seven.id}`]);
  }
  await using screen = await render(<h1 style={titleTransition(eight.id)}>Grade 8 piano</h1>);
  await screen.rerender(<Overview />);
  await expect.element(screen.getByRole("link", { name: /Grade 7 piano/ }).last()).toBeVisible();
  expect(named(screen.container)).toEqual([`n${eight.id}`]);
});

it("stays where it is when its only note is deleted before the record has connected", async () => {
  const only = piano("01M6AFACT0PIAN0GRADE8NNNNN", "facts/piano-grade-8.md", "Grade 8 piano");
  withNotes(only);
  const record = { ...vi.mocked(useRecord)(), status: "connecting" as const };
  vi.mocked(useRecord).mockReturnValue(record);
  await using screen = await render(<Overview />);
  await expect.element(ask(screen)).toBeVisible();
  record.client?.delete(only.id);
  await screen.rerender(<Overview />);
  // Its placeholder would take away the open note too, and what the note knows about being deleted.
  await expect.element(screen.getByRole("heading", { level: 1, name: "Home" })).toBeInTheDocument();
});
