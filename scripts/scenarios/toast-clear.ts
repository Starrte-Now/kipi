import type { Page } from "playwright";

import type { Scenario } from "./scenario.ts";

const WINDOWS = [
  { width: 1280, height: 800 },
  { width: 1024, height: 640 },
  { width: 761, height: 800 },
  { width: 390, height: 780 },
  { width: 320, height: 640 },
];

/** Notes every link and button in the bars that a toast sits on, in any frame from now on. */
const WATCH = `{
  globalThis.covered = new Set();
  const look = () => {
    for (const control of document.querySelectorAll(".bar :is(a, button), .tabs :is(a, button)")) {
      const box = control.getBoundingClientRect();
      if (box.width === 0) continue;
      for (const y of [box.top + 1, box.top + box.height / 2, box.bottom - 1]) {
        for (const x of [box.left + 1, box.left + box.width / 2, box.right - 1]) {
          if (document.elementFromPoint(x, y)?.closest(".toasts")) {
            covered.add(control.getAttribute("aria-label") ?? control.textContent.trim());
          }
        }
      }
    }
    requestAnimationFrame(look);
  };
  look();
}`;

async function copies(page: Page) {
  await page.getByRole("button", { name: /^Copy/ }).first().click();
  await page.locator(".toast").first().waitFor();
}

/** A toast that lands on the bar takes the press meant for what is under it. */
export default {
  next: "/",
  steps: [
    {
      name: "what Kipi says after a press never sits on the bar, from the moment it comes until it has gone",
      run: async (page) => {
        for (const size of WINDOWS) {
          await page.setViewportSize(size);
          await page.goto(new URL("/", page.url()).href);
          await page.getByRole("button", { name: /^Copy/ }).first().waitFor();
          await page.evaluate(WATCH);
          await copies(page);
          await copies(page);
          await page.mouse.move(size.width / 2, size.height - 120);
          await page.locator(".toast").first().waitFor({ state: "detached" });
          const covered = String(await page.evaluate("[...covered].join(', ')"));
          if (covered) throw new Error(`At ${size.width}px a toast sat on: ${covered}`);
        }
      },
    },
  ],
} satisfies Scenario;
