import { beforeEach, expect, it } from "vite-plus/test";
import { page, userEvent } from "vite-plus/test/browser";

import { render } from "../../test/render.tsx";
import { Namer } from "../naming.ts";
import type { Ai } from "../offer.ts";
import { placeIn } from "../place.ts";
import { Brief } from "./Brief.tsx";
import "../styles.css";
import "../look.css";
import "../motion.css";

const NOW = Date.UTC(2026, 11, 26, 9);
const idOf = (n: number) => `01M6AF${String(n).padStart(20, "0")}`;
const noted = (texts: ReadonlyArray<string>, ai: Ai) => {
  const used = new Map(ai?.used?.notes.map(({ id, times }) => [id, times]));
  return new Namer().name(
    texts.map((text, n) => ({
      id: idOf(n),
      title: `Note ${n}`,
      text,
      details: [],
      // The first ones were kept a month ago.
      made: NOW - (texts.length - n) * 5 * 86_400_000,
      used: used.get(idOf(n)) ?? 0,
      replaced: false,
    })),
    NOW,
  );
};
const TEXTS = [
  "Then Aiko called.",
  "With Aiko and Farid.",
  "In Kyoto, Aiko was late.",
  "Then Farid called.",
  "Seen in Kyoto.",
  "Nothing.",
];
const ui = (ai: Ai, phone = true) => <Brief naming={noted(TEXTS, ai)} now={NOW} ai={ai} phone={phone} />;
const searchOf = ({ router }: Awaited<ReturnType<typeof render>>) => placeIn(router.state.location.search);
const uses = (...ids: ReadonlyArray<string>): Ai => ({
  connected: true,
  used: { by: ["claude.ai"], notes: ids.map((id) => ({ id, times: 3 })) },
});

beforeEach(() => {
  localStorage.clear();
  localStorage.setItem("kipi:shown-dots", "1");
});

const middle = (target: Element) => {
  const { top, bottom } = target.getBoundingClientRect();
  return (top + bottom) / 2;
};

/** A finger that lands on the disc, slides to the middle of each target in turn, and stays down. */
function finger(disc: Element) {
  const fire = (type: string, y: number) =>
    disc.dispatchEvent(
      new PointerEvent(type, { bubbles: true, isPrimary: true, pointerId: 1, clientX: 60, clientY: y }),
    );
  // A made-up pointer can't be captured.
  Object.defineProperty(disc, "setPointerCapture", { value: () => undefined });
  return {
    down: () => fire("pointerdown", middle(disc)),
    to: (target: Element) => fire("pointermove", middle(target)),
    up: (target: Element) => {
      fire("pointerup", middle(target));
      // As a browser does after any press.
      disc.dispatchEvent(new MouseEvent("click", { bubbles: true, detail: 1 }));
    },
    cancel: () => fire("pointercancel", 0),
  };
}

it("leads from what an AI used to those notes, and to the new ones among them", async () => {
  await page.viewport(390, 844);
  await using screen = await render(ui(uses(idOf(0), idOf(5))));
  await expect
    .element(screen.getByText("Claude used 2 of your 6 notes this week, 1 of them new"))
    .toBeVisible();
  await expect
    .element(screen.getByRole("link", { name: "1 of them new" }))
    .toHaveAttribute("href", "/?week=new");
  await screen.getByRole("link", { name: "2 of your 6 notes" }).click();
  await expect.poll(() => searchOf(screen)).toEqual({ week: "used" });
});

it("is Kipi's mark and nothing to press where a hand has a mouse", async () => {
  await page.viewport(1200, 844);
  await using screen = await render(ui(uses(idOf(0)), false));
  await expect.element(screen.getByText(/^Claude used/)).toBeVisible();
  await expect.element(screen.getByRole("button")).not.toBeInTheDocument();
  expect(screen.container.querySelector(".brief-map[data-used]")).not.toBeNull();
});

it("opens the names under a finger that holds the disc, and goes to the one it lets go on", async () => {
  await page.viewport(390, 844);
  await using screen = await render(ui(uses(idOf(1), idOf(3))));
  const map = screen.getByRole("button", { name: /^Your notes/ });
  await expect.element(map).toHaveAttribute("data-used");
  const touch = finger(map.element());
  await expect.element(screen.getByText("Hold the circle to go to a name")).toBeVisible();
  touch.down();
  await expect.element(screen.getByText("Slide down to a name")).toBeVisible();
  const kyoto = screen.getByRole("link", { name: "Kyoto 2" });
  touch.to(kyoto.element());
  await expect.element(kyoto).toHaveAttribute("data-picked");
  // None of these was used, so the dot isn't lit while the finger is on them.
  await expect.element(screen.getByText("2 notes", { exact: true })).toBeVisible();
  await expect.element(map).not.toHaveAttribute("data-used");
  touch.to(screen.getByRole("link", { name: "Aiko 3" }).element());
  await expect.element(screen.getByText("Claude used 1 of these 3 this week")).toBeVisible();
  await expect.element(map).toHaveAttribute("data-used");
  touch.to(kyoto.element());
  touch.up(kyoto.element());
  await expect.poll(() => searchOf(screen)).toEqual({ name: "Kyoto" });
  await expect.element(map).toHaveAttribute("aria-expanded", "false");
  await expect.element(screen.getByText("Hold the circle to go to a name")).not.toBeInTheDocument();
});

it("goes nowhere when the finger slides back or is taken away", async () => {
  await page.viewport(390, 844);
  await using screen = await render(ui(uses()));
  const map = screen.getByRole("button", { name: /^Your notes/ });
  const touch = finger(map.element());
  const kyoto = screen.getByRole("link", { name: "Kyoto 2" });
  touch.down();
  await expect.element(kyoto).toBeVisible();
  touch.to(kyoto.element());
  touch.to(map.element());
  touch.up(map.element());
  await expect.element(kyoto).not.toBeInTheDocument();
  touch.down();
  await expect.element(kyoto).toBeVisible();
  touch.to(kyoto.element());
  touch.cancel();
  await expect.element(kyoto).not.toBeInTheDocument();
  expect(searchOf(screen)).toEqual({});
});

it("opens the names at a tap or a key, to press, and closes at a press outside", async () => {
  await page.viewport(390, 844);
  await using screen = await render(ui(uses()));
  const map = screen.getByRole("button", { name: /^Your notes/ });
  const kyoto = screen.getByRole("link", { name: "Kyoto 2" });
  await map.click();
  await expect.element(kyoto).toBeVisible();
  await screen.getByText(/^6 notes/).click();
  await expect.element(kyoto).not.toBeInTheDocument();
  map.element().focus();
  await userEvent.keyboard("{Enter}");
  await expect.element(map).toHaveAttribute("aria-expanded", "true");
  await userEvent.keyboard("{Escape}");
  await expect.element(map).toHaveAttribute("aria-expanded", "false");
  await map.click();
  await kyoto.click();
  await expect.poll(() => searchOf(screen)).toEqual({ name: "Kyoto" });
});

it("keeps every name it offers within reach on a small phone, and the rest one press on", async () => {
  await page.viewport(320, 568);
  const names = "Aiko Farid Okafor Lind Petra Marta Joost Nils Selma Ravi Tomas Ines".split(" ");
  const texts = names.flatMap((name) => [`Then ${name} called.`, `Told ${name} of it.`]);
  await using screen = await render(<Brief naming={noted(texts, uses())} now={NOW} ai={uses()} phone />);
  await screen.getByRole("button", { name: /^Your notes/ }).click();
  await expect.element(screen.getByRole("navigation")).toBeVisible();
  const rows = [...screen.getByRole("navigation").element().querySelectorAll("a")];
  expect(rows).toHaveLength(10);
  const foot = screen.getByRole("navigation").element().getBoundingClientRect().bottom;
  for (const row of rows) expect(row.getBoundingClientRect().bottom).toBeLessThanOrEqual(foot);
  expect(document.documentElement.scrollWidth).toBeLessThanOrEqual(320);
  await screen.getByRole("link", { name: "Every name 12" }).click();
  await expect.poll(() => searchOf(screen)).toEqual({ view: "names" });
});

it("claims nothing of an AI until it is known", async () => {
  await using screen = await render(ui(undefined));
  await expect.element(screen.getByText("6 notes in your record")).toBeVisible();
  await screen.rerender(ui({ connected: false }));
  await expect.element(screen.getByText("6 notes. The ones your AI uses will have a dot.")).toBeVisible();
});

it("shows once how the disc is held, and goes nowhere", async () => {
  localStorage.clear();
  await page.viewport(390, 844);
  await using screen = await render(ui(uses(idOf(0))));
  await expect.element(screen.getByText("Hold, slide, then let go")).toBeVisible();
  await expect
    .poll(() => screen.container.querySelector("[data-picked]")?.textContent, { timeout: 6000 })
    .toBe("Kyoto 2");
  // No one can press or hear what only shows.
  expect(screen.container.querySelector(".brief-names")).toHaveProperty("inert", true);
  await expect.poll(() => screen.container.querySelector(".brief-finger"), { timeout: 6000 }).toBeNull();
  expect(screen.container.querySelector(".brief-names")).toBeNull();
  expect(searchOf(screen)).toEqual({});
  expect(localStorage.getItem("kipi:shown-dots")).toBe("1");
});

it("stops showing at the first press, which lands", async () => {
  localStorage.clear();
  await page.viewport(390, 844);
  await using screen = await render(ui(uses(idOf(0))));
  await expect.poll(() => screen.container.querySelector(".brief-names"), { timeout: 6000 }).not.toBeNull();
  await screen.getByRole("link", { name: /of your 6 notes/ }).click({ force: true });
  await expect.poll(() => searchOf(screen)).toEqual({ week: "used" });
  await expect.poll(() => screen.container.querySelector(".brief-finger, .brief-names")).toBeNull();
});

it("keeps the page its size while it is pressed", async () => {
  await page.viewport(390, 844);
  await using screen = await render(<section className="overview home">{ui(uses())}</section>);
  const home = screen.container.querySelector(".home");
  const map = screen.getByRole("button", { name: /^Your notes/ });
  const stays = async () => {
    await expect.poll(() => home?.matches(":active")).toBe(true);
    expect(home && getComputedStyle(home).scale).toBe("none");
    expect(home?.getAnimations()).toEqual([]);
  };
  await Promise.all([map.click({ delay: 800 }), stays()]);
});
