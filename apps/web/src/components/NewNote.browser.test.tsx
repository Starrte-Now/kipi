import { beforeEach, expect, it, vi } from "vite-plus/test";
import { page } from "vite-plus/test/browser";

import "../styles.css";
import "../look.css";
import { render } from "../../test/render.tsx";
import { tab } from "../../test/tab.ts";
import { ask } from "../ask.ts";
import { arrival, saveOnline, useRecord } from "../record.ts";
import { NewNote } from "./NewNote.tsx";

vi.mock(import("../ask.ts"), async (original) => ({ ...(await original()), ask: vi.fn() }));
vi.mock(import("../record.ts"), async (original) => ({
  ...(await original()),
  useRecord: vi.fn(),
  arrival: vi.fn(async () => {}),
  saveOnline: vi.fn(async () => undefined),
}));

const PIANO = {
  id: "01M6AFACT0PIAN0GRADE8NNNNN",
  path: "facts/piano-grade-8.md",
  raw: "---\nid: 01M6AFACT0PIAN0GRADE8NNNNN\ntype: Fact\ntitle: Grade 8 piano\n---\nPassed.\n",
};
const AIKO = [1, 2].map((n) => ({
  id: `01M6AFACT0PIAN0GRADE8NNNA${n}`,
  path: `facts/aiko-${n}.md`,
  raw: `---\nid: 01M6AFACT0PIAN0GRADE8NNNA${n}\ntype: Fact\ntitle: Call ${n}\n---\nThen Aiko called.\n`,
}));
type Status = ReturnType<typeof useRecord>["status"];
function withRecord(status: Status) {
  const { client } = tab(PIANO, ...AIKO);
  // What was made comes back with the next change that is synced.
  vi.mocked(arrival).mockImplementation(async (id) => {
    client.state.remote.set(id, { ...PIANO, rev: 1, class: "normal" });
  });
  vi.mocked(useRecord).mockReturnValue({
    client,
    status,
    manifest: null,
    files: [],
    filesLoaded: true,
    schemaLoaded: true,
    proposals: [],
  });
}

/** What was sent to be made, one after another. */
const made = () =>
  vi
    .mocked(ask)
    .mock.calls.filter(([path]) => path === "/api/notes")
    .map(([, init]) => JSON.parse(typeof init?.body === "string" ? init.body : "null") as unknown);

beforeEach(async () => {
  await page.viewport(1280, 800);
  vi.clearAllMocks();
  vi.mocked(ask).mockImplementation(async (path) =>
    path === "/api/notes" ? { kind: "ok", value: "made" } : { kind: "offline" },
  );
  withRecord("live");
});

it("is ready to be written, and saves by itself once it says something", async () => {
  await using screen = await render(<NewNote />);
  const title = screen.getByRole("textbox", { name: "Title" });
  await expect.element(title).toHaveFocus();
  await title.fill("Call the visa office");
  // A title still being typed isn't a note yet.
  expect(made()).toEqual([]);
  await screen.getByRole("textbox", { name: "Text" }).fill("Ask about the slot.");
  await expect.element(screen.getByText("Saved.")).toBeVisible();
  expect(made()).toEqual([
    expect.objectContaining({ type: "Fact", fields: { title: "Call the visa office" } }),
  ]);
  expect(arrival).toHaveBeenCalledOnce();
});

/** Whether closing the page asks first. */
const leaving = () => !dispatchEvent(new Event("beforeunload", { cancelable: true }));

it("says it's saved only once the record has every word of it", async () => {
  await using screen = await render(<NewNote />);
  await screen.getByRole("textbox", { name: "Title" }).fill("Call the visa office");
  const text = screen.getByRole("textbox", { name: "Text" });
  await text.click();
  // Left alone, the title is kept without waiting for more.
  await expect.element(screen.getByText("Saved.")).toBeVisible();
  const { promise, resolve } = Promise.withResolvers<undefined>();
  vi.mocked(saveOnline).mockReturnValueOnce(promise);
  await text.fill("Ask about the slot.");
  expect(screen.container.textContent).not.toContain("Saved.");
  // Closing the page sends it at once, in a request that outlives the page.
  dispatchEvent(new Event("pagehide"));
  await vi.waitFor(() => expect(saveOnline).toHaveBeenCalledOnce());
  const edit = vi.mocked(saveOnline).mock.calls[0]?.[1];
  expect(edit?.(PIANO.raw)).toMatch(/title: Call the visa office\n[^]*\nAsk about the slot\.\n$/);
  expect(screen.container.textContent).not.toContain("Saved.");
  expect(leaving()).toBe(false);
  // More words can't go until these have, so closing the page now would lose them.
  await text.fill("Ask about the slot in March.");
  expect(leaving()).toBe(true);
  resolve(undefined);
  await expect.element(screen.getByText("Saved.")).toBeVisible();
  expect(leaving()).toBe(false);
});

it("makes nothing of a page left blank", async () => {
  {
    await using screen = await render(<NewNote />);
    await screen.getByRole("textbox", { name: "Title" }).fill("   ");
  }
  expect(made()).toEqual([]);
});

it("says when it couldn't save, and has the words again on the next blank page", async () => {
  vi.mocked(ask).mockResolvedValue({ kind: "offline" });
  {
    await using screen = await render(<NewNote />);
    await screen.getByRole("textbox", { name: "Text" }).fill("Ask about the slot.");
    await expect.element(screen.getByRole("status").last()).not.toBeEmptyDOMElement();
    await expect.element(screen.getByText("Saved.")).not.toBeInTheDocument();
  }
  await vi.waitFor(() => expect(made().length).toBeGreaterThan(1));
  await using screen = await render(<NewNote />);
  await expect.element(screen.getByRole("textbox", { name: "Text" })).toHaveValue("Ask about the slot.");
  await screen.getByRole("textbox", { name: "Text" }).fill("");
});

it("says where it will turn up as it's written, and offers what isn't a note until then", async () => {
  await using screen = await render(<NewNote />);
  await expect.element(screen.getByText(/^Nothing to file\./)).toBeVisible();
  await expect.element(screen.getByRole("link", { name: "Lock a passport or ID" })).toBeVisible();
  await screen.getByRole("textbox", { name: "Text" }).fill("Lunch with Aiko.");
  await expect.element(screen.getByRole("link", { name: "Aiko" })).toHaveAttribute("href", "/?name=Aiko");
  await expect.element(screen.getByRole("link", { name: "Lock a passport or ID" })).not.toBeInTheDocument();
});
