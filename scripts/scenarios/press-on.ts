import { setTimeout } from "node:timers/promises";

import * as S from "effect/Schema";
import type { Page } from "playwright";

import type { Scenario } from "./scenario.ts";

/** How long after the first press the second one comes, in ms. */
const GAPS = [0, 10, 20, 40, 80];

const NOTE = '.main a[href^="/n/"]';

const Point = S.Struct({ x: S.Number, y: S.Number });

/** The middle of the first one that can be seen, once there is one: Home draws its cards again as the record comes in. */
async function middle(page: Page, selector: string) {
  const found = await page.waitForFunction(`(() => {
    const boxes = [...document.querySelectorAll(${JSON.stringify(selector)})].map((one) => one.getBoundingClientRect());
    const box = boxes.find(({ width }) => width > 0);
    return box && { x: box.x + box.width / 2, y: box.y + box.height / 2 };
  })()`);
  return S.decodeUnknownSync(Point)(await found.jsonValue());
}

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
            await middle(page, NOTE);
            await page.waitForTimeout(500);
            const from = await middle(page, NOTE);
            const to = await middle(page, `${bar} a[href="/today"]`);
            await devtools.send("Emulation.setCPUThrottlingRate", { rate: 6 });
            const first = press(from);
            await setTimeout(gap);
            await Promise.all([first, press(to)]);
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
