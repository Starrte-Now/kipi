import type { Scenario } from "./scenario.ts";

export default {
  next: "/settings",
  steps: [
    {
      name: "she can't delete her account by a stray press: it takes the words first",
      run: async (page) => {
        await page.getByRole("link", { name: /^Delete your account/ }).click();
        const press = page.getByRole("button", { name: "Delete with your passkey" });
        await press.waitFor();
        if (await press.isEnabled()) throw new Error("the button works before she typed anything");
        await page.getByLabel(/^Type delete my account/).fill("delete my acount");
        if (await press.isEnabled()) throw new Error("the button works with the wrong words");
      },
    },
    {
      name: "with the words and her passkey it goes, and what she kept isn't there any more",
      run: async (page) => {
        const { origin } = new URL(page.url());
        await page.getByLabel(/^Type delete my account/).fill("delete my account");
        await page.getByRole("button", { name: "Delete with your passkey" }).click();
        await page.waitForURL((url) => url.pathname !== "/delete-account");
        const notes = await page.request.get(`${origin}/api/notes`);
        if (notes.ok()) throw new Error("her notes still open after she deleted the account");
      },
    },
  ],
} satisfies Scenario;
