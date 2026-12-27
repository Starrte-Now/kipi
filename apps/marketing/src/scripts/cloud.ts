// The memory is Kipi's logo: a disc with a hole for each part of a life, and the amber dot in the last one.
import { PAPERS } from "./poses.ts";

/** A disc, or a hole in it. */
export interface Disc {
  readonly x: number;
  readonly y: number;
  readonly r: number;
}

/** The logo's units: its disc is 34 across the middle, its holes 4.5 and the amber one 6.5. */
const MARK = { disc: 34, hole: 4.5, amber: 6.5, at: 13 } as const;

/** In disc radiuses: each paper's hole, in the papers' order, and the amber dot's. */
export const HOLES: ReadonlyArray<Disc> = PAPERS.map(({ hole: [x, y] }) => ({
  x: x / MARK.disc,
  y: y / MARK.disc,
  r: MARK.hole / MARK.disc,
}));
export const AMBER: Disc = {
  x: MARK.at / MARK.disc,
  y: MARK.at / MARK.disc,
  r: MARK.amber / MARK.disc,
};

/** Where a hole is while the disc is there. */
export const holeIn = (disc: Disc, hole: Disc): Disc => ({
  x: disc.x + hole.x * disc.r,
  y: disc.y + hole.y * disc.r,
  r: hole.r * disc.r,
});

const TAU = Math.PI * 2;

export class Cloud {
  readonly #context: CanvasRenderingContext2D;
  #ratio = 1;
  #width = 0;
  #height = 0;
  ink = "#000";
  #empty = true;

  readonly canvas: HTMLCanvasElement;

  constructor(canvas: HTMLCanvasElement) {
    this.canvas = canvas;
    const context = canvas.getContext("2d");
    if (!context) throw new Error("This browser draws no canvas");
    this.#context = context;
  }
  size(width: number, height: number) {
    this.#ratio = Math.min(2, devicePixelRatio || 1);
    this.#width = width;
    this.#height = height;
    this.canvas.width = Math.round(width * this.#ratio);
    this.canvas.height = Math.round(height * this.#ratio);
  }
  clear() {
    if (this.#empty) return;
    this.#empty = true;
    this.#context.setTransform(this.#ratio, 0, 0, this.#ratio, 0, 0);
    this.#context.clearRect(0, 0, this.#width, this.#height);
  }
  /** `lit` is one of the holes, filled with amber as strongly as `glow`. */
  draw(disc: Disc, holes: ReadonlyArray<Disc>, lit?: Disc, glow = 0) {
    const c = this.#context;
    this.clear();
    this.#empty = false;
    c.setTransform(this.#ratio, 0, 0, this.#ratio, 0, 0);
    const fill = ({ x, y, r }: Disc) => {
      if (r <= 0.05) return;
      c.beginPath();
      c.arc(x, y, r, 0, TAU);
      c.fill();
    };
    c.fillStyle = this.ink;
    fill(disc);
    c.globalCompositeOperation = "destination-out";
    for (const hole of holes) fill(hole);
    c.globalCompositeOperation = "source-over";
    if (!lit) return;
    c.globalAlpha = glow;
    c.fillStyle = "#ffb000";
    fill(lit);
    c.globalAlpha = 1;
  }
}
