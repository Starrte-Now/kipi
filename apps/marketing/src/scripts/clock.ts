// One scroll, one animation. A scene is cut into beats, and each beat is one place the page comes to rest. Arriving at one
// plays it from the last one's end to its own, and there it stays until the next scroll.
import { progress } from "./math.ts";

export interface Scene {
  /** The scroll position of its first beat, and how far it stays pinned after that. */
  readonly from: number;
  readonly hold: number;
  /** How long it is in its own drawing's terms, in pixels, and how much of that is its title. */
  readonly length: number;
  readonly lead: number;
}
/** So many seconds to get as far as this, from 0 to 1. */
export type Leg = readonly [seconds: number, played: number];

export class Clock {
  /** Seconds into the scene. */
  #now = 0;
  readonly #marks: ReadonlyArray<readonly [at: number, played: number]>;
  readonly #ends: ReadonlyArray<number>;

  constructor(beats: ReadonlyArray<ReadonlyArray<Leg>>) {
    const marks: Array<readonly [number, number]> = [[0, 0]];
    let at = 0;
    this.#ends = beats.map((legs) => {
      for (const [seconds, played] of legs) marks.push([(at += seconds), played]);
      return at;
    });
    this.#marks = marks;
  }
  get beats() {
    return this.#ends.length;
  }
  /** Runs for `spent` milliseconds towards the end of a beat (-1 is before the first). Says whether there's more to play. */
  tick(spent: number, beat: number, seen: boolean): boolean {
    const goal = this.#ends[beat] ?? (beat < 0 ? 0 : (this.#ends.at(-1) ?? 0));
    if (!seen) this.#now = goal;
    // Whatever was left of the beats before this one is caught up quickly, and going back is quicker still.
    const behind = this.#now < (this.#ends[beat - 1] ?? 0) || beat >= this.beats;
    const seconds = spent / 1000;
    if (this.#now < goal) this.#now = Math.min(goal, this.#now + seconds * (behind ? 7 : 1));
    else this.#now = Math.max(goal, this.#now - seconds * 11);
    return this.#now !== goal;
  }
  /** How far the scene has played, from 0 to 1. */
  get played() {
    const i = Math.max(
      1,
      this.#marks.findIndex(([at]) => at >= this.#now),
    );
    const [a, b] = [this.#marks[i - 1] ?? [0, 0], this.#marks[i] ?? [1, 1]];
    return a[1] + (b[1] - a[1]) * progress(this.#now, a[0], b[0]);
  }
}
