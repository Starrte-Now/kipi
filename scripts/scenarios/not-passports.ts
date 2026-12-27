import type { Page } from "playwright";

/** A file whose name could be a passport's is offered the lock first (lock-passport.ts). Says these aren't any. */
export async function notPassports(page: Page, count: number) {
  for (let left = count; left > 0; left--)
    await page.getByRole("button", { name: "This file isn't a passport or ID" }).click();
}
