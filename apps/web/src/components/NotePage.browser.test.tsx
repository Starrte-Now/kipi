import { createMemoryHistory, RouterProvider } from "@tanstack/react-router";
import { createRoot } from "react-dom/client";
import { beforeEach, expect, it, vi } from "vite-plus/test";
import { page, userEvent } from "vite-plus/test/browser";

import "../styles.css";
import "../look.css";
import { routerInPage } from "../../test/router.ts";
import { tab } from "../../test/tab.ts";
import { useRecord } from "../record.ts";

vi.mock(import("../ask.ts"), async (original) => ({
  ...(await original()),
  ask: vi.fn(async () => ({ kind: "offline" as const })),
}));
vi.mock(import("../record.ts"), async (original) => ({
  ...(await original()),
  start: vi.fn(async () => {}),
  useRecord: vi.fn(),
}));

const id = (n: number) => `01M6AFACT0PIAN0GRADE${String(n).padStart(2, "0")}NNNN`;
const NOTES = [
  ["Oldest", "Aiko was there."],
  ["Bread", "Flour and water."],
  ["Middle", "Then Aiko and Farid called."],
  ["Newest", "Told Aiko about Farid."],
].map(([title = "", text = ""], n) => ({
  id: id(n),
  path: `facts/${n}.md`,
  raw: `---\nid: ${id(n)}\ntype: Fact\ntitle: ${title}\n---\n${text}\n`,
}));

beforeEach(() => {
  localStorage.clear();
  sessionStorage.clear();
  vi.mocked(useRecord).mockReturnValue({
    client: tab(...NOTES).client,
    status: "live",
    manifest: null,
    files: [],
    filesLoaded: true,
    schemaLoaded: true,
    proposals: [],
  });
});

async function app(at: string, width = 1280) {
  await page.viewport(width, 900);
  const router = routerInPage();
  router.update({ ...router.options, history: createMemoryHistory({ initialEntries: [at] }) });
  const container = document.createElement("div");
  document.body.append(container);
  const root = createRoot(container);
  root.render(<RouterProvider router={router} />);
  return {
    router,
    path: () => router.state.location.pathname,
    title: (name: string) => page.getByRole("heading", { level: 1, name }),
    back: () => page.getByRole("complementary", { name: "Around this note" }).getByRole("link").first(),
    [Symbol.dispose]() {
      root.unmount();
      container.remove();
    },
  };
}

it("keeps to the list a note was opened from: beside it, by key, and on the way back", async () => {
  using shown = await app("/?name=Aiko");
  await page
    .getByRole("link", { name: /Newest/ })
    .last()
    .click();
  await expect.element(shown.title("Newest")).toBeVisible();
  await expect.element(shown.back()).toHaveTextContent("Aiko");
  await expect.element(page.getByText("The newest in Aiko, after Middle.").first()).toBeVisible();
  // Bread is older than this one, and isn't among Aiko's.
  await userEvent.keyboard("jj");
  await expect.element(shown.title("Oldest")).toBeVisible();
  await userEvent.keyboard("k");
  await expect.element(shown.title("Middle")).toBeVisible();
  await userEvent.keyboard("{Escape}");
  await expect.element(shown.title("Aiko")).toBeVisible();
  expect(shown.router.state.location.search).toEqual({ name: "Aiko" });
});

it("goes from a note to another by its sentences, and back through each by name", async () => {
  using shown = await app("/");
  await page
    .getByRole("link", { name: /Middle/ })
    .last()
    .click();
  await expect.element(shown.back()).toHaveTextContent("Home");
  await page.getByRole("complementary").getByRole("link", { name: "Oldest" }).click();
  await expect.element(shown.title("Oldest")).toBeVisible();
  await expect.element(shown.back()).toHaveTextContent("Middle");
  await shown.back().click();
  await expect.element(shown.title("Middle")).toBeVisible();
  await expect.element(shown.back()).toHaveTextContent("Home");
});

it("leads Home from a note that was opened by its address", async () => {
  using shown = await app(`/n/${id(2)}`);
  await expect.element(shown.back()).toHaveTextContent("Home");
  await shown.back().click();
  await expect.poll(shown.path).toBe("/");
});

it("has the way back and the sentences on the sheet itself where nothing fits beside it", async () => {
  using _shown = await app(`/n/${id(2)}`, 390);
  await expect
    .element(page.getByRole("group", { name: "Around this note" }).getByText(/^It mentions/))
    .toBeVisible();
  await expect.element(page.getByRole("article").getByRole("link", { name: "Home" })).toBeVisible();
  expect(document.documentElement.scrollWidth).toBeLessThanOrEqual(390);
});

it("takes Find to Home from any page, and Esc back to it", async () => {
  using shown = await app(`/n/${id(2)}`);
  await expect.element(shown.title("Middle")).toBeVisible();
  await userEvent.keyboard("/");
  const line = page.getByRole("textbox", { name: "What do you need?" });
  await expect.element(line).toHaveFocus();
  expect(shown.path()).toBe("/");
  await userEvent.keyboard("{Escape}");
  await expect.element(shown.title("Middle")).toBeVisible();
});

it("has Move, Privacy and Delete in a menu beside what the note is", async () => {
  using _shown = await app(`/n/${id(1)}`);
  const more = page.getByRole("button", { name: "More" });
  await expect.element(more).toBeInViewport({ ratio: 1 });
  await more.click();
  await expect.element(page.getByRole("menuitem", { name: "Delete" })).toBeVisible();
  await page.getByRole("menuitem", { name: "Move" }).click();
  await expect.element(page.getByText("Kept at facts/1.md")).toBeInViewport({ ratio: 1 });
  await more.click();
  await page.getByRole("menuitem", { name: "Privacy" }).click();
  await expect.element(page.getByText("Kept at facts/1.md")).not.toBeInTheDocument();
  await expect.element(page.getByRole("button", { name: "Make sensitive" })).toBeInViewport({ ratio: 1 });
  await more.click();
  await page.getByRole("menuitem", { name: "Delete" }).click();
  await expect.element(page.getByRole("alertdialog", { name: "Delete Bread?" })).toBeVisible();
});
