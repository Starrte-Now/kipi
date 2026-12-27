import type { Page } from "playwright";

import type { Scenario } from "./scenario.ts";

const at = (page: Page, path: string) => page.waitForURL((url) => url.pathname + url.hash === path);
const focused = (page: Page) =>
  page.evaluate<string>("document.activeElement?.getAttribute('href') ?? document.activeElement?.tagName");

export default {
  next: "/",
  steps: [
    {
      name: "the number keys go to each place",
      run: async (page) => {
        await page.getByRole("heading", { level: 1, name: "Home" }).waitFor();
        for (const [key, path] of [
          ["3", "/files"],
          ["4", "/diary"],
          ["5", "/secrets"],
          ["2", "/today"],
          ["1", "/"],
        ] as const) {
          await page.keyboard.press(key);
          await at(page, path);
        }
        await page.getByRole("heading", { level: 1, name: "Home" }).waitFor();
      },
    },
    {
      name: "j and k move along the notes, and along the open ones, Enter opens and Esc goes back",
      run: async (page) => {
        await page.getByRole("region", { name: "Notes" }).getByRole("link").first().waitFor();
        await page.keyboard.press("j");
        const first = await focused(page);
        await page.keyboard.press("j");
        const second = await focused(page);
        await page.keyboard.press("k");
        if (first === second || (await focused(page)) !== first)
          throw new Error(`j and k went from ${first} to ${second} to ${await focused(page)}`);
        await page.keyboard.press("Enter");
        await page.waitForURL(/\/n\/\w{26}$/);
        await page.getByRole("article").waitFor();
        const opened = page.url();
        await page.keyboard.press("j");
        await page.waitForURL((url) => /\/n\/\w{26}$/.test(url.pathname) && url.href !== opened);
        await page.keyboard.press("Escape");
        await page.waitForURL((url) => url.pathname === "/");
      },
    },
    {
      name: "/ goes to Home's line from any page, where typing only types, and Esc leads back",
      run: async (page) => {
        await page.keyboard.press("3");
        await page.getByRole("heading", { level: 1, name: "No files yet." }).waitFor();
        const under = Number(await page.evaluate("document.documentElement.scrollHeight - innerHeight"));
        if (under > 0) throw new Error(`the empty page scrolls ${under}px to nothing`);
        await page.keyboard.press("/");
        await page.locator("#ask:focus").waitFor();
        await page.keyboard.type("b14?");
        if ((await page.locator("#ask").inputValue()) !== "b14?")
          throw new Error("a shortcut took what was typed");
        await page.keyboard.press("Escape");
        await page.locator("#ask[value='']").waitFor();
        await page.keyboard.press("Escape");
        await at(page, "/files");
      },
    },
    {
      name: "? lists the keys, and turning them off leaves only ⌘K",
      run: async (page) => {
        await page.keyboard.press("?");
        const help = page.getByRole("dialog", { name: "Keyboard shortcuts" });
        await help.waitFor();
        await help.getByRole("switch", { name: /Single-key shortcuts/ }).click();
        await page.keyboard.press("Escape");
        await help.waitFor({ state: "detached" });
        await page.keyboard.press("1");
        await at(page, "/files");
        await page.keyboard.press("ControlOrMeta+k");
        await page.locator("#ask:focus").waitFor();
        await page.keyboard.type("hotkeys");
        await page.getByRole("button", { name: "Keyboard shortcuts" }).click();
        await help.getByRole("switch", { name: /Single-key shortcuts/ }).click();
        await page.keyboard.press("Escape");
        await help.waitFor({ state: "detached" });
        await page.keyboard.press("3");
        await at(page, "/files");
      },
    },
  ],
} satisfies Scenario;
