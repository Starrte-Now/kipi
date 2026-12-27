import type { Scenario } from "./scenario.ts";

const score = /IELTS Academic, November 2026/;

export default {
  next: "/",
  steps: [
    {
      name: "the overview lists her record",
      run: async (page) => {
        await page.getByRole("list", { name: "Ready to copy" }).getByText("8.0").waitFor();
        const notes = page.getByRole("region", { name: "Notes" });
        await notes.getByRole("link", { name: /TUM MSc Informatics, Winter 2027/ }).waitFor();
        await notes.getByRole("link", { name: score }).waitFor();
        await notes.getByText("Replaced.", { exact: true }).waitFor();
      },
    },
    {
      name: "a name in it leads to every note that says so, and back",
      run: async (page) => {
        await page.getByRole("link", { name: /^Browse \d+ names$/ }).click();
        await page.getByRole("link", { name: /^Dr Okafor, \d notes$/ }).click();
        await page.getByRole("heading", { level: 1, name: "Dr Okafor" }).waitFor();
        await page
          .getByRole("region", { name: "Notes" })
          .getByRole("link", { name: /TUM MSc Informatics/ })
          .waitFor();
        await page.getByRole("link", { name: "What keeps coming up" }).click();
        await page.getByRole("heading", { level: 1, name: "What keeps coming up" }).waitFor();
        await page.keyboard.press("Escape");
        await page.waitForURL((url) => url.pathname === "/" && url.search === "");
      },
    },
    {
      name: "a test score opens, and says only she can see it",
      run: async (page) => {
        await page.getByRole("region", { name: "Notes" }).getByRole("link", { name: score }).click();
        await page.waitForURL(/\/n\//);
        await page.getByRole("heading", { level: 1, name: "IELTS Academic, November 2026" }).waitFor();
        await page.getByRole("button", { name: "Only you can see it" }).waitFor();
      },
    },
  ],
} satisfies Scenario;
