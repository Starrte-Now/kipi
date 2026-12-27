import { expect, it } from "vite-plus/test";

import { ROLES, USES } from "./uses.ts";
import { BUILD } from "./uses/build.ts";
import { LIFE } from "./uses/life.ts";
import { STUDY } from "./uses/study.ts";
import { WORK } from "./uses/work.ts";

it("gives every use case its own page, with something to ask and how to do it", () => {
  expect(new Set(USES.map(({ slug }) => slug)).size).toBe(USES.length);
  for (const { slug, say, get, steps, also, know } of USES) {
    expect(slug).toMatch(/^[a-z]+(-[a-z]+)*$/);
    expect([say, get].every(Boolean)).toBe(true);
    expect(Math.min(steps.length, also.length, know.length), slug).toBeGreaterThan(0);
  }
});

it("lists every use case that's written under a role, and none twice in one", () => {
  const written = [...STUDY, ...WORK, ...BUILD, ...LIFE];
  expect(USES.map(({ slug }) => slug).toSorted()).toEqual(written.map(({ slug }) => slug).toSorted());
  for (const { name, uses } of ROLES) {
    expect(new Set(uses).size, name).toBe(uses.length);
    expect(uses.length, name).toBeGreaterThan(5);
  }
});
