import type { Scenario } from "./scenario.ts";

export default {
  empty: true,
  next: "/",
  steps: [
    {
      name: "with nothing kept yet, she picks a scholarship and sees what it asks for, with no AI",
      run: async (page) => {
        await page.getByRole("link", { name: /^Start Türkiye Scholarships/ }).click();
        await page.waitForURL(/\/n\/\w{26}$/);
        await page.getByText("0 of 9 ready").waitFor();
        await page.getByText("ID card or passport, valid when it closes").waitFor();
      },
    },
    {
      name: "what only she can say, she ticks, and it counts",
      run: async (page) => {
        await page.getByRole("checkbox", { name: "Under 30: done" }).click();
        await page.getByText("1 of 9 ready").waitFor();
      },
    },
    {
      name: "the program's link opens the same application, never a second one",
      run: async (page) => {
        const { href, origin } = new URL(page.url());
        await page.goto(`${origin}/start/turkiye-masters`);
        await page.waitForURL(href);
        await page.goto(`${origin}/start/nowhere`);
        await page.getByText("Kipi doesn't have this program yet.").waitFor();
      },
    },
  ],
} satisfies Scenario;
