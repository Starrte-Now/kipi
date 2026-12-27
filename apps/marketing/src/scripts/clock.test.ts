import { expect, it } from "vite-plus/test";

import { Clock } from "./clock.ts";

/** Two beats of a second each: the first gets to 0.4, the second to the end. */
const scene = () => new Clock([[[1, 0.4]], [[1, 1]]]);
/** Runs until there's nothing left to play, and says how many seconds that took. */
const run = (clock: Clock, beat: number, seen = true) => {
  let frames = 0;
  while (clock.tick(16, beat, seen) && frames < 1000) frames++;
  return (frames * 16) / 1000;
};

it("plays one beat from start to finish, then waits for the next scroll", () => {
  const clock = scene();
  expect(run(clock, 0)).toBeCloseTo(1, 1);
  expect(clock.played).toBeCloseTo(0.4);
  expect(clock.tick(5000, 0, true)).toBe(false);
  expect(clock.played).toBeCloseTo(0.4);
  expect(run(clock, 1)).toBeCloseTo(1, 1);
  expect(clock.played).toBe(1);
});

it("hurries through a beat you scrolled past, and goes back quicker still", () => {
  const clock = scene();
  expect(run(clock, 1)).toBeLessThan(1.3);
  expect(run(clock, -1)).toBeLessThan(0.3);
  expect(clock.played).toBe(0);
});

it("is already where it should be when nobody was watching", () => {
  const clock = scene();
  expect(clock.tick(16, 1, false)).toBe(false);
  expect(clock.played).toBe(1);
});
