import { readFileSync } from "node:fs";
import { join } from "node:path";

import { describe, expect, it } from "vite-plus/test";

const ROOT = join(import.meta.dirname, "..");
const read = (path: string) => readFileSync(join(ROOT, path));

/** What a PNG's header says of it. A colour type of 2 has no transparency. */
const png = (file: Buffer) => ({
  width: file.readUInt32BE(16),
  height: file.readUInt32BE(20),
  colour: file.readUInt8(25),
});

describe("the icon on a tab and on a phone's Home Screen", () => {
  it("is the same for the app and the site", () => {
    for (const name of ["apple-touch-icon.png", "favicon.png", "favicon.svg"])
      expect(read(`apps/web/public/${name}`).equals(read(`apps/marketing/public/${name}`))).toBe(true);
  });

  it("fills an iPhone's square, which shows black through anything transparent", () => {
    expect(png(read("apps/web/public/apple-touch-icon.png"))).toEqual({ width: 180, height: 180, colour: 2 });
  });

  it.each([
    "apps/web/src/routes/__root.tsx",
    "apps/worker/src/auth/pages.ts",
    "apps/marketing/src/pages/index.astro",
    "apps/marketing/src/layouts/Page.astro",
  ])("is named by %s", (page) => {
    const source = read(page).toString();
    expect(source).toContain("/apple-touch-icon.png");
    expect(source).toContain("/favicon.png");
    expect(source).toContain("/favicon.svg");
  });
});
