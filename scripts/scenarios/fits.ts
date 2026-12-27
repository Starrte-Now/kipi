import type { Page } from "playwright";

import type { Scenario } from "./scenario.ts";

const WIDTHS = [320, 390, 639];

/** How far the page can be pushed sideways, at its worst until `until` settles. */
async function tooWide(page: Page, until: () => Promise<void>): Promise<number> {
  await page.evaluate(`{
    globalThis.worst = 0;
    const look = () => {
      worst = Math.max(worst, document.documentElement.scrollWidth - innerWidth);
      looking = requestAnimationFrame(look);
    };
    var looking = requestAnimationFrame(look);
  }`);
  await until();
  const worst = await page.evaluate("cancelAnimationFrame(looking), worst");
  return Number(worst);
}

async function fits(page: Page, what: string, until: () => Promise<void>) {
  const by = await tooWide(page, until);
  if (by > 0) throw new Error(`${what} is ${by}px wider than a window of ${page.viewportSize()?.width}px`);
}

/** A page that can be pushed sideways slides about under a thumb. */
export default {
  next: "/review",
  steps: [
    {
      name: "what she checks fits a phone, and still does as it flies off",
      run: async (page) => {
        for (const width of WIDTHS) {
          await page.setViewportSize({ width, height: 768 });
          await page.goto(new URL("/review", page.url()).href);
          await page.getByRole("button", { name: /^It's right/ }).waitFor();
          await fits(page, "Review", () => page.waitForTimeout(300));
          await fits(page, "A checked card", async () => {
            await page.getByRole("button", { name: /^It's right/ }).click();
            await page.getByRole("button", { name: /^Undo/ }).waitFor();
            await page.waitForTimeout(600);
          });
        }
      },
    },
    {
      name: "a note fits a phone, and still does while she writes in it",
      run: async (page) => {
        for (const width of WIDTHS) {
          await page.setViewportSize({ width, height: 768 });
          await page.goto(new URL("/n/01M6AM78G0STS7TB29G7A10DCY", page.url()).href);
          const edit = page.getByRole("button", { name: "Edit the text" });
          await edit.waitFor();
          await fits(page, "A note", () => page.waitForTimeout(300));
          await fits(page, "A note's text", async () => {
            await edit.click();
            await page.locator(".cm-content").waitFor();
            await page.waitForTimeout(300);
          });
        }
      },
    },
  ],
} satisfies Scenario;
