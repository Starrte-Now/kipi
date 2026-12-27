import { setTimeout } from "node:timers/promises";

import type { Scenario } from "./scenario.ts";

/** How long after the first press the second one comes, in ms. */
const GAPS = [0, 10, 20, 40, 80];

/** The browser holds the page while a note's title sets out, and gives every press meanwhile to the page itself. */
export default {
  next: "/",
  steps: [
    {
      name: "a press on the bar lands while a note she pressed on Home is still opening",
      run: async (page) => {
        const devtools = await page.context().newCDPSession(page);
        // Not `mouse.click`, which waits for the page to have heard one press before it sends the next.
        const press = async (at: { x: number; y: number }) =>
          await Promise.all(
            (["mousePressed", "mouseReleased"] as const).map((type) =>
              devtools.send("Input.dispatchMouseEvent", { type, ...at, button: "left", clickCount: 1 }),
            ),
          );
        for (const [size, bar] of [
          [{ width: 1280, height: 800 }, ".bar nav"],
          [{ width: 390, height: 780 }, "nav.tabs"],
        ] as const) {
          await page.setViewportSize(size);
          for (const gap of GAPS) {
            await page.goto(new URL("/", page.url()).href);
            const note = page.locator('.main a[href^="/n/"]').first();
            const place = page.locator(`${bar} a[href="/today"]`);
            await note.waitFor();
            // Painted before the app runs, with a bar of its own that the app's takes the place of.
            await page.locator(".frame").waitFor({ state: "detached" });
            await page.waitForTimeout(500);
            const [from, to] = [await note.boundingBox(), await place.boundingBox()];
            if (!from || !to) throw new Error("There is no note on Home, or no Needs you in the bar.");
            await devtools.send("Emulation.setCPUThrottlingRate", { rate: 6 });
            const first = press({ x: from.x + 20, y: from.y + from.height / 2 });
            await setTimeout(gap);
            await Promise.all([first, press({ x: to.x + to.width / 2, y: to.y + to.height / 2 })]);
            await devtools.send("Emulation.setCPUThrottlingRate", { rate: 1 });
            await page.waitForTimeout(400);
            const { pathname } = new URL(page.url());
            if (pathname !== "/today")
              throw new Error(`At ${size.width}px a press ${gap}ms after the note's was lost: ${pathname}`);
          }
        }
      },
    },
  ],
} satisfies Scenario;
