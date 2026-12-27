import { expect, it } from "vite-plus/test";

import { USES } from "./uses.ts";

it("gives every use case its own page, with something to ask and how to do it", () => {
  expect(new Set(USES.map(({ slug }) => slug)).size).toBe(USES.length);
  for (const { slug, say, get, steps, also, know } of USES) {
    expect(slug).toMatch(/^[a-z]+(-[a-z]+)*$/);
    expect([say, get].every(Boolean)).toBe(true);
    expect(Math.min(steps.length, also.length, know.length), slug).toBeGreaterThan(0);
  }
});
