import type { Page } from "playwright";

import type { Scenario } from "./scenario.ts";

const openedAgain = async (page: Page) => {
  await page.reload();
  await page
    .getByRole("link", { name: /IELTS Academic/ })
    .first()
    .waitFor();
};

/** Kipi keeps a copy on the device to be quick and to work offline. Without one it still has to open. */
export default {
  next: "/",
  steps: [
    {
      name: "her record opens in a browser that keeps no databases",
      run: async (page) => {
        await page.addInitScript(
          `indexedDB.open = () => { throw new DOMException("The operation is insecure.", "SecurityError"); };`,
        );
        await openedAgain(page);
      },
    },
    {
      name: "her record opens when the browser gives no lock",
      run: async (page) => {
        await page.addInitScript(
          `navigator.locks.request = () => Promise.reject(new Error("The provided callback is no longer runnable."));`,
        );
        await openedAgain(page);
      },
    },
  ],
} satisfies Scenario;
