// The page's one long scene. Six papers break into printed dots, the dots gather into a memory, a dot grows back into the
// paper that answers each question, and one answer lands in three AIs. The amber dot runs through all of it.
import { Clock } from "./clock.ts";
import type { Leg, Scene } from "./clock.ts";
import { Cloud, layout, loupe, MARK } from "./cloud.ts";
import type { Disc, Dot } from "./cloud.ts";
import { startDay } from "./day.ts";
import { layoutOf } from "./layout.ts";
import type { Kind } from "./layout.ts";
import { startNotes } from "./notes.ts";
import { startWeb } from "./web.ts";
import { easeInOut, easeOut, lerp, one, progress } from "./math.ts";
import { ASK, ASK_FROM, ASKED, END, FLAT, OUTS, PAPERS, poseAt, tracks } from "./poses.ts";
import type { Paper, Pose } from "./poses.ts";

interface Box {
  readonly left: number;
  readonly top: number;
  readonly width: number;
  readonly height: number;
}
/** A place the dot rests, between two scroll positions. `pop`: it appears there. `gone`: it isn't seen on its way to the next. */
interface Stop {
  readonly box: () => Box;
  readonly from: number;
  readonly to: number;
  readonly pop?: true;
  readonly gone?: true;
  readonly hidden?: () => boolean;
}

const CAPTIONS = [
  [0.1, 0.215],
  [0.39, 0.462],
  [0.905, 1.085],
  [1.105, 3],
] as const;
/** The sheet and the line that answer each question, and the part of the memory it comes from. */
const ASKS: ReadonlyArray<{ sheet: string; line: string; scale: number; group: Paper }> = [
  { sheet: "cv", line: "first", scale: 0.94, group: "card" },
  { sheet: "shortlist", line: "mine", scale: 1, group: "ielts" },
  { sheet: "project", line: "next", scale: 0.94, group: "project" },
  { sheet: "passport", line: "expires", scale: 1.02, group: "passport" },
];
if (ASKS.length !== ASKED) throw new Error("The story leaves room for a different number of questions");
const asked = (i: number, u: number) => ASK_FROM + ASK * (i + u);
const APART = { from: 0.19, step: 0.009, length: 0.045 } as const;
const BLOOM = [0.375, 0.43] as const;
const SPREAD = [0.802, 0.856] as const;
/** What one machine saves: the dot goes to it, writes, and comes home. Then it goes out to all the others. */
const SAVE = {
  go: 0.9,
  there: 0.938,
  write: 0.945,
  wrote: 1,
  leave: 1.012,
  home: 1.055,
} as const;
const SEND = { from: 1.075, step: 0.012, length: 0.085 } as const;
const TAU = 75;

/** The scenes in the page's order, cut into beats: how long each part takes, and where it gets to in the scene's own terms. */
const share = (whole: number) => (seconds: number, at: number) => [seconds, at / whole] as const;
const told = share(END);
/** Where each question rests: answered, with its line still marked. */
const answered = (i: number) => told(3.2, asked(i, 0.725));
/** A scene with a title. It's `LEAD` screens long, and `screens` is the rest of it. */
const LEAD = 0.6;
const titled = (screens: number, end: number) => {
  const whole = LEAD + screens;
  const leg = (seconds: number, at: number) => [seconds, (LEAD + (at / end) * screens) / whole] as const;
  return {
    leg,
    title: [
      [1.3, 0.12 / whole],
      [0.8, LEAD / whole],
    ] as const,
  };
};
const NOTES = titled(4.38, 6);
const WEB = titled(5.08, 6.45);
const DAY = titled(5.68, 5.75);
/** One line of the scene, or one moment of the day, to a beat. */
const BEATS = {
  story: [
    [told(1.1, 0.07), told(1.1, 0.185)],
    [told(2.9, 0.446)],
    [answered(0)],
    [answered(1)],
    [answered(2)],
    [answered(3)],
    [told(1.4, 0.9), told(1.7, 1.049), told(0.9, 1.07)],
    [told(2.6, END)],
  ],
  quiet: [[[3.4, 1]]],
  notes: [
    [...NOTES.title, NOTES.leg(2.1, 1.48)],
    [NOTES.leg(1.1, 2.3)],
    [NOTES.leg(1.8, 3.22)],
    [NOTES.leg(4.2, 6)],
  ],
  web: [[...WEB.title, WEB.leg(0.6, 0.5)], [WEB.leg(4, 3.4)], [WEB.leg(4.4, 6.45)]],
  day: [
    [...DAY.title, DAY.leg(0.9, 0.42)],
    ...[1.42, 2.42, 3.42, 4.42, 5.75].map((at) => [DAY.leg(1.9, at)]),
  ],
  close: [[[3.2, 1]]],
} satisfies Record<string, ReadonlyArray<ReadonlyArray<Leg>>>;
type Name = keyof typeof BEATS;
const NAMES = ["story", "quiet", "notes", "web", "day", "close"] as const satisfies ReadonlyArray<Name>;
/** Each scene's length in screens. The first two and the last have no title. */
const SCREENS: Record<Name, number> = {
  story: 13.3,
  quiet: 2.1,
  notes: 4.38,
  web: 5.08,
  day: 5.68,
  close: 2,
};

const stopAt = (name: string) => one(`[data-stop=${name}]`);
const boxOf = (el: Element) => () => el.getBoundingClientRect();
const downPage = (el: Element) => el.getBoundingClientRect().top + scrollY;
const mixDisc = (a: Disc, b: Disc, t: number): Disc => ({
  x: lerp(a.x, b.x, t),
  y: lerp(a.y, b.y, t),
  r: lerp(a.r, b.r, t),
});
const round = (x: number, y: number, r: number): Box => ({
  left: x - r,
  top: y - r,
  width: r * 2,
  height: r * 2,
});

function canvas(selector: string): HTMLCanvasElement {
  const found = one(selector);
  if (!(found instanceof HTMLCanvasElement)) throw new Error(`${selector} is not a canvas`);
  return found;
}

const apart = (group: number, at: number) =>
  progress(at, APART.from + APART.step * group, APART.from + APART.step * group + APART.length);

const move = (el: HTMLElement, pose: Pose, x: number, y: number) => {
  el.style.transform = `translate(-50%,-50%) translate3d(${x}px,${y}px,0) scale(${pose.scale}) rotateX(${pose.rx}deg) rotateY(${pose.ry}deg) rotateZ(${pose.rz}deg)`;
};

/** A scene after its title. */
const body = ({ from, lead, length }: Scene) => ({ from: from + lead, length: length - lead });

export interface Story {
  readonly changed: () => void;
}

export function startStory(still: boolean, onFrame: () => void): Story {
  const root = document.documentElement;
  const dot = one("#dot");
  const story = one(".story");
  const stage = one(".stage");
  const row = one(".hero .row");
  const quiet = one(".quiet");
  const close = one(".close");
  const ending = one(".pin", close);
  const logo = one(".close .logo");
  const said = one(".close .said");
  const map = layout();
  const cloud = new Cloud(canvas("canvas.memory"));
  const end = new Cloud(canvas("canvas.mark-dots"));
  const papers = PAPERS.map((paper) => ({ ...paper, el: one(`[data-paper=${paper.name}]`, stage) }));
  const outs = OUTS.map((name) => {
    const el = one(`[data-out=${name}]`, stage);
    return { name, el, slot: one(".slot", el), fly: one(`[data-fly=${name}]`, stage) };
  });
  const asks = ASKS.map((ask, i) => {
    const el = one(`[data-ask="${i}"]`, stage);
    const sheet = one(`[data-paper=${ask.sheet}]`, stage);
    return {
      scale: ask.scale,
      el,
      sheet,
      group: PAPERS.findIndex(({ name }) => name === ask.group),
      ink: one(`[data-line=${ask.line}] u`, sheet),
      words: [...el.querySelectorAll<HTMLElement>("h3 i")],
      answer: one(".answer", el),
    };
  });
  /** Sheets that only answer a question, and are never in the opening pile. */
  const extras = asks.map(({ sheet }) => sheet).filter((sheet) => !papers.some(({ el }) => el === sheet));
  const savedNote = one('[data-out="laptop"] .dimmed', stage);
  const saves = one('[data-out="laptop"] .slot', stage);
  const day = startDay();
  const web = startWeb();
  const notes = startNotes();
  const titles = (["notes", "web", "day"] as const).map((name) => ({
    name,
    pin: one(".pin", one(`.${name}`)),
  }));
  const captions = [...stage.querySelectorAll<HTMLElement>(".caps li")];
  const rolls = [...quiet.querySelectorAll<HTMLElement>(".roll span")];
  const stays = one(".two", quiet);

  let width = 0;
  /** The window's height with a phone's bars showing, and with them folded away: one stop of the page. */
  let height = 0;
  let tall = 0;
  let paper = 0;
  /** The machines stack on a phone, so there they go by its height too. */
  let machine = 0;
  /** How much further down the pile starts than it would by itself. */
  let lower = 0;
  let kind: Kind = "wide";
  let wide = true;
  /** The middle and the width of the part of the window the scene is drawn in, and how far that is from the window's own. */
  let [centre, page, aside] = [0, 0, 0];
  /** How much lower the papers lie: in a book there are no words below them. */
  let drop = 0;
  let path = tracks(wide);
  let stops: ReadonlyArray<Stop> = [];
  let eased = scrollY;
  let before = 0;
  let raf = 0;
  let sources: ReadonlyArray<Dot> = [];
  const born = performance.now();
  const pointer = { x: 0, y: 0, on: 0, to: 0, tx: 0, ty: 0 };

  // --- The beats. Everything below still reads one long scroll, as if each scene were scrubbed by it.
  const clocks: Record<Name, Clock> = {
    story: new Clock(BEATS.story),
    quiet: new Clock(BEATS.quiet),
    notes: new Clock(BEATS.notes),
    web: new Clock(BEATS.web),
    day: new Clock(BEATS.day),
    close: new Clock(BEATS.close),
  };
  const sections: Record<Name, HTMLElement> = {
    story,
    quiet,
    notes: one(".notes"),
    web: one(".web"),
    day: one(".day"),
    close,
  };
  let scenes: Record<Name, Scene>;
  const lie = (name: Name): Scene => {
    const el = sections[name];
    const lead = "notes web day".includes(name) ? height * LEAD : 0;
    return {
      from: el.offsetTop,
      hold: el.offsetHeight - tall,
      length: height * SCREENS[name] + lead,
      lead,
    };
  };
  function lay() {
    for (const stop of rests) stop.top = downPage(stop.el);
    scenes = {
      story: lie("story"),
      quiet: lie("quiet"),
      notes: lie("notes"),
      web: lie("web"),
      day: lie("day"),
      close: lie("close"),
    };
  }
  let down = true;
  /** The beat the page is on or on its way to: a little scroll either way is enough to tell. */
  const beatOf = ({ from }: Scene) => Math.floor((scrollY + tall * (down ? 0.92 : 0.08) - from) / tall);
  const extra = (name: Name) => {
    const { from, hold, length } = scenes[name];
    return clocks[name].played * length - Math.min(hold, Math.max(0, eased - from));
  };
  /** The scroll position as one scene sees it. */
  const seenBy = (name: Name) => eased + extra(name);
  /** And as the dot does, past every scene. */
  const along = () => NAMES.reduce((sum, name) => sum + extra(name), eased);
  /** Where a place on the page comes in that. */
  const spot = (y: number) =>
    NAMES.reduce((sum, name) => {
      const { from, hold, length } = scenes[name];
      return from + hold < y ? sum + length - hold : sum;
    }, y);
  const storyAt = () => ((seenBy("story") - scenes.story.from) / scenes.story.length) * END;

  // --- The memory
  function discAt(at: number): Disc {
    const whole = {
      x: centre,
      y: height * { wide: 0.475, stack: 0.43, book: 0.52 }[kind],
      r: Math.min(height * 0.325, page * 0.42),
    };
    const beside = {
      wide: { x: width * 0.228, y: height * 0.52, r: Math.min(height * 0.35, width * 0.185) },
      stack: { x: centre, y: height * 0.255, r: Math.min(width * 0.32, height * 0.155) },
      book: { x: centre, y: height * 0.325, r: Math.min(page * 0.4, height * 0.205) },
    }[kind];
    const top = {
      wide: { x: centre, y: height * 0.222, r: height * 0.105 },
      stack: { x: centre, y: height * 0.165, r: height * 0.062 },
      book: { x: centre, y: height * 0.175, r: height * 0.066 },
    }[kind];
    if (at < SPREAD[0]) return mixDisc(whole, beside, easeInOut(progress(at, 0.448, 0.488)));
    return mixDisc(beside, top, easeInOut(progress(at, SPREAD[0], SPREAD[1])));
  }
  const slotOf = (disc: Disc): Box =>
    round(disc.x + map.amber.x * disc.r, disc.y + map.amber.y * disc.r, map.pitch * 0.47 * disc.r);

  /** Where each printed dot is on its paper, once the paper lies flat. */
  function print(): ReadonlyArray<Dot> {
    return papers.flatMap(({ name, el, cols, rows }) => {
      const pose = poseAt(path[name], FLAT, easeInOut);
      if (!pose) return [];
      const [w, h] = [el.offsetWidth * pose.scale, el.offsetHeight * pose.scale];
      const turn = (pose.rz * Math.PI) / 180;
      const r = 0.36 * Math.min(w / cols, h / rows);
      return Array.from({ length: cols * rows }, (_, n) => {
        const x = (((n % cols) + 0.5) / cols - 0.5) * w;
        const y = ((Math.floor(n / cols) + 0.5) / rows - 0.5) * h;
        return {
          x: centre + pose.x * paper + x * Math.cos(turn) - y * Math.sin(turn),
          y: height * 0.44 + drop + pose.y * paper + x * Math.sin(turn) + y * Math.cos(turn),
          r,
        };
      });
    });
  }

  function memory(at: number) {
    if (at < APART.from || at > END + 0.2) return cloud.clear();
    const disc = discAt(at);
    const bloom = progress(at, BLOOM[0], BLOOM[1]);
    const open = { ...disc, r: disc.r * easeInOut(bloom) * (1 + 0.05 * Math.sin(bloom * Math.PI)) };
    const now = Math.min(ASKS.length - 1, Math.max(0, Math.floor((at - ASK_FROM) / ASK)));
    const u = (at - ASK_FROM) / ASK - now;
    const inAsk = at >= ASK_FROM && u <= 1;
    const glow = inAsk ? easeOut(progress(u, 0.02, 0.16)) * (1 - progress(u, 0.88, 1)) : 0;
    const group = asks[now]?.group ?? 0;
    const start = originOf(group);
    const reach = Math.max(60, disc.r * 0.42);
    const dots: Array<Dot> = [];
    const lit: Array<Dot> = [];
    for (const [i, place] of map.at.entries()) {
      const { cols, rows } = PAPERS[place.group] ?? { cols: 1, rows: 1 };
      const left = APART.from + APART.step * place.group + APART.length;
      if (at < left) {
        if (apart(place.group, at) < 1) continue;
      }
      const late = ((place.n * 11) % (cols * rows)) / (cols * rows);
      const t = progress(at, left + late * 0.032, left + late * 0.032 + 0.088);
      const goal = {
        x: disc.x + place.x * disc.r,
        y: disc.y + place.y * disc.r,
        r: map.pitch * 0.345 * disc.r,
      };
      const from = sources[i];
      if (t < 1 && from) {
        const e = easeInOut(t);
        // Every dot turns the same way round, so the crowd swirls.
        const [mx, my] = [
          (from.x + goal.x) / 2 - (goal.y - from.y) * 0.42,
          (from.y + goal.y) / 2 + (goal.x - from.x) * 0.42,
        ];
        const s = 1 - e;
        dots.push({
          x: s * s * from.x + 2 * s * e * mx + e * e * goal.x,
          y: s * s * from.y + 2 * s * e * my + e * e * goal.y,
          r: lerp(from.r, goal.r, e) * (1 - 0.28 * Math.sin(e * Math.PI)),
        });
        continue;
      }
      // Lighting a part sends one ring through the rest.
      const ring = inAsk
        ? Math.exp(
            -(((Math.hypot(place.x - start.x, place.y - start.y) - progress(u, 0, 0.36) * 2.3) / 0.17) ** 2),
          ) * 0.36
        : 0;
      const kept = progress(at, SAVE.home - 0.006, SAVE.home + 0.013);
      const saved =
        kept > 0 && kept < 1
          ? Math.exp(
              -(((Math.hypot(place.x - map.amber.x, place.y - map.amber.y) - kept * 1.9) / 0.2) ** 2),
            ) * 0.5
          : 0;
      const arrive =
        Math.exp(-(((Math.hypot(place.x, place.y) - bloom * 1.3) / 0.16) ** 2)) *
        (bloom > 0 && bloom < 1 ? 0.3 : 0);
      const here = loupe({ ...goal, r: goal.r * (1 + ring + arrive + saved) }, pointer, reach);
      if (inAsk && place.group === group) {
        if (i !== start.i || u < 0.16 || u > 0.985) lit.push({ ...here, r: here.r * (1 + 0.12 * glow) });
      } else dots.push(here);
    }
    cloud.draw(open, dots, lit, 0.64 * glow, glow);
  }
  /** The note that opens: its part's own, nearest where the paper goes. */
  function originOf(group: number) {
    let best = { i: 0, x: 0, y: 0 };
    let most = -Infinity;
    for (const [i, { x, y, group: g }] of map.at.entries()) {
      const score = wide ? x - Math.abs(y) * 0.4 : y - Math.abs(x) * 0.4;
      if (g === group && score > most) [best, most] = [{ i, x, y }, score];
    }
    return best;
  }

  // --- The papers
  function pile(at: number, lift: number, risen = 0) {
    const loose = 1 - progress(at, 0.08, FLAT);
    // In a book the pile starts beside the headline: small enough to stay on its own page, and facing the reader more.
    const book = kind === "book";
    const [grow, spread, lean] = book ? [lerp(0.66, 1, risen), 0.012, lerp(0.2, 1, risen)] : [1, 0.05, 1];
    for (const [k, { name, el, cols, rows }] of papers.entries()) {
      const q = apart(k, at);
      const pose = poseAt(path[name], at, easeInOut);
      const shown = pose !== undefined && q < 1;
      el.style.visibility = shown ? "" : "hidden";
      if (!shown) continue;
      const deep = (k + 1) * 0.0075 * loose;
      move(
        el,
        book ? { ...pose, scale: pose.scale * grow, rx: pose.rx * lean } : pose,
        aside + pose.x * paper * grow + pointer.tx * width * deep,
        drop + pose.y * paper * grow + lift * (1 + (5 - k) * spread) + pointer.ty * height * deep,
      );
      el.style.clipPath = "";
      el.classList.toggle("bare", q > 0);
      el.style.setProperty("--dim", (q > 0 ? easeOut(progress(q, 0, 0.62)) : pose.dim).toFixed(3));
      el.style.setProperty("--cover", q > 0 ? "var(--ink)" : "var(--bg)");
      // The page comes apart the way it was printed: a screen of dots.
      if (q > 0) {
        const [w, h] = [el.offsetWidth / cols, el.offsetHeight / rows];
        const r = lerp(Math.hypot(w, h) * 0.52, 0.36 * Math.min(w, h), easeInOut(q));
        el.style.maskImage = `radial-gradient(circle at center,#000 ${(r - 0.6).toFixed(2)}px,transparent ${(r + 0.4).toFixed(2)}px)`;
        el.style.maskSize = `${w}px ${h}px`;
      } else el.style.maskImage = "";
    }
  }

  function question(at: number) {
    const disc = discAt(at);
    for (const [i, ask] of asks.entries()) {
      const u = (at - ASK_FROM) / ASK - i;
      const on = u > 0 && u < 1;
      ask.el.style.visibility = on ? "visible" : "hidden";
      if (!on) continue;
      const leave = progress(u, 0.87, 0.97);
      ask.el.style.opacity = String(1 - leave);
      ask.el.style.transform = `translate3d(0,${-34 * easeInOut(leave)}px,0)`;
      for (const [j, word] of ask.words.entries()) {
        const t = easeOut(progress(u, 0.02 + j * 0.022, 0.19 + j * 0.022));
        word.style.opacity = String(Math.min(1, t * 1.6));
        word.style.transform = `translate3d(0,${(1 - t) * 0.72}em,0) rotate(${(1 - t) * 7}deg)`;
      }
      const spoken = easeOut(progress(u, 0.5, 0.64));
      ask.answer.style.opacity = String(spoken);
      ask.answer.style.transform = `translate3d(0,${(1 - spoken) * 24}px,0)`;

      // A dot opens into the paper it stands for, and closes back into it.
      const out = progress(u, 0.16, 0.4) * (1 - progress(u, 0.84, 0.985));
      const el = ask.sheet;
      el.style.visibility = out > 0 ? "" : "hidden";
      if (out <= 0) continue;
      const e = easeInOut(out);
      const full = easeInOut(progress(out, 0.22, 1));
      const from = originOf(ask.group);
      const small = map.pitch * 0.345 * disc.r * 2 * 1.12;
      const [w, h] = [el.offsetWidth, el.offsetHeight];
      const side = Math.min(w, h);
      const whole = ask.scale * { wide: 1, stack: 0.6, book: 0.78 }[kind];
      const goal = {
        wide: { x: width * 0.432, y: height * 0.52 },
        stack: { x: centre, y: height * 0.485 },
        book: { x: centre, y: height * 0.67 },
      }[kind];
      const x = lerp(disc.x + from.x * disc.r, goal.x, e) - width / 2;
      const y =
        lerp(disc.y + from.y * disc.r, goal.y, e) - Math.sin(e * Math.PI) * height * 0.05 - height * 0.44;
      move(
        el,
        {
          x: 0,
          y: 0,
          scale: lerp(small / side, whole, e),
          rx: Math.sin(e * Math.PI) * 18,
          ry: Math.sin(e * Math.PI) * -26,
          rz: (1 - e) * -14,
          dim: 0,
        },
        x,
        y - progress(u, 0.4, 0.84) * height * 0.012,
      );
      el.style.maskImage = "";
      el.classList.toggle("bare", out < 1);
      el.style.clipPath =
        out < 1
          ? `inset(${((h - side) / 2) * (1 - full)}px ${((w - side) / 2) * (1 - full)}px round ${lerp(side / 2, 2, full)}px)`
          : "";
      el.style.setProperty("--cover", "var(--amber)");
      el.style.setProperty("--dim", (1 - progress(out, 0.3, 0.78)).toFixed(3));
      const swept = easeInOut(progress(u, 0.43, 0.56));
      const let_go = easeInOut(progress(u, 0.73, 0.82));
      ask.ink.style.clipPath = `inset(0 ${(1 - swept) * 100}% 0 ${let_go * 100}% round .9em)`;
    }
  }

  function answers(at: number) {
    const slot = slotOf(discAt(at));
    const view = stage.getBoundingClientRect();
    for (const [i, { name, el, slot: gap, fly }] of outs.entries()) {
      const pose = poseAt(path[name], at, easeOut);
      el.style.visibility = pose ? "" : "hidden";
      if (pose) move(el, pose, aside + pose.x * machine, pose.y * machine);
      if (name === "laptop") {
        el.style.setProperty("--lid", `${(1 - easeInOut(progress(at, 0.85, 0.925))) * -84}deg`);
        const wrote = easeInOut(progress(at, SAVE.write, SAVE.wrote));
        gap.style.clipPath = `inset(-1% ${(1 - wrote) * 100}% -1% 0 round .28em)`;
        savedNote.style.opacity = String(progress(at, SAVE.home, SAVE.home + 0.015));
        continue;
      }
      const t = progress(at, SEND.from + (i - 1) * SEND.step, SEND.from + (i - 1) * SEND.step + SEND.length);
      gap.style.opacity = String(progress(t, 0.93, 1));
      fly.style.opacity = t > 0 && t < 1 ? "1" : "0";
      if (t <= 0 || t >= 1) continue;
      const to = gap.getBoundingClientRect();
      const e = easeInOut(progress(t, 0, 0.8));
      const spread = easeOut(progress(t, 0.72, 1));
      const h = lerp(slot.height, to.height, e);
      const w = lerp(h, to.width, spread);
      const x = lerp(slot.left, to.left - view.left, e);
      const y = lerp(slot.top, to.top - view.top, e) - Math.sin(e * Math.PI) * height * 0.07;
      fly.style.width = `${w}px`;
      fly.style.height = `${h}px`;
      fly.style.borderRadius = `${lerp(h / 2, h * 0.22, spread)}px`;
      fly.style.transform = `translate3d(${x}px,${y}px,0)`;
    }
  }

  function scene(at: number, risen: number) {
    const intro = still ? 1 : easeOut(progress(performance.now() - born, 150, 1300));
    if (at < ASK_FROM)
      pile(
        at,
        lerp(lower - height * (kind === "book" ? 0.93 : 0.51), 0, risen) + (1 - intro) * height * 0.45,
        risen,
      );
    if (at >= ASK_FROM) for (const { el } of papers) el.style.visibility = "hidden";
    for (const el of extras) el.style.visibility = "hidden";
    question(at);
    memory(at);
    answers(at);
    for (const [i, caption] of captions.entries()) {
      const [from, to] = CAPTIONS[i] ?? [0, 0];
      const shown = progress(at, from, from + 0.022);
      caption.style.opacity = String(Math.min(shown, 1 - progress(at, to - 0.014, to)));
      caption.style.transform = `translateY(${(1 - easeOut(shown)) * 30 - 24 * progress(at, to - 0.014, to)}px)`;
    }
  }

  // --- The end: each part of the memory draws together into its own hole in the logo.
  const merged = () => (still ? 1 : clocks.close.played);
  function finale() {
    const c = merged();
    if (!still && eased < close.offsetTop - height * 1.05) return;
    const view = ending.getBoundingClientRect();
    const box = logo.getBoundingClientRect();
    const r = box.width / 2;
    const shrink = easeInOut(progress(c, 0.1, 0.8));
    const disc = {
      x: box.left - view.left + r,
      y: lerp(height * 0.53, box.top - view.top + r, shrink),
      r: lerp(Math.min(height * 0.4, page * 0.44), r, shrink),
    };
    const dots = map.at.map((place) => {
      const hole = PAPERS[place.group]?.hole ?? [0, 0];
      const late = ((place.n * 7) % 13) / 13;
      const t = easeInOut(
        progress(c, 0.2 + place.group * 0.035 + late * 0.1, 0.6 + place.group * 0.035 + late * 0.1),
      );
      const [hx, hy] = [hole[0] / MARK.disc, hole[1] / MARK.disc];
      const turn = t * (1 - t) * 1.5;
      const [dx, dy] = [(place.x - hx) * (1 - t), (place.y - hy) * (1 - t)];
      return loupe(
        {
          x: disc.x + (hx + dx * Math.cos(turn) - dy * Math.sin(turn)) * disc.r,
          y: disc.y + (hy + dx * Math.sin(turn) + dy * Math.cos(turn)) * disc.r,
          r: lerp(map.pitch * 0.345 * (1 - 0.45 * t), MARK.hole / MARK.disc, t ** 7) * disc.r,
        },
        pointer,
        c < 0.8 ? disc.r * 0.4 : 1,
      );
    });
    end.draw(disc, dots);
    const spoken = easeOut(progress(c, 0.74, 0.94));
    said.style.opacity = String(spoken);
    said.style.transform = `translateY(${(1 - spoken) * 34}px)`;
    const m = easeInOut(progress(c, 0.3, 0.8));
    const home = MARK.at / MARK.disc;
    last = round(
      view.left + disc.x + lerp(map.amber.x, home, m) * disc.r,
      view.top + disc.y + lerp(map.amber.y, home, m) * disc.r,
      lerp(map.pitch * 0.47, MARK.amber / MARK.disc, m) * disc.r,
    );
  }
  let last: Box = round(0, 0, 0);

  function calm() {
    const c = clocks.quiet.played;
    const turn = [0.14, 0.32, 0.5].reduce((n, from) => n + easeInOut(progress(c, from, from + 0.13)), 0);
    for (const [i, line] of rolls.entries()) {
      const off = i - turn;
      line.style.transform = `rotateX(${-off * 82}deg) translateZ(.5em)`;
      line.style.opacity = String(Math.max(0, 1 - Math.abs(off) * 1.7));
    }
    stays.style.opacity = String(0.16 + 0.84 * progress(c, 0.62, 0.73));
  }

  // --- The amber dot
  const inkEnd = (ink: HTMLElement, right: boolean) => (): Box => {
    const { left, right: edge, top, height: thick } = ink.getBoundingClientRect();
    return { left: right ? edge - thick : left, top, width: thick, height: thick };
  };
  const inMemory = (): Box => {
    const box = slotOf(discAt(storyAt()));
    return { ...box, top: box.top + stage.getBoundingClientRect().top };
  };
  /** On a phone the pile starts right below the headline's button, wherever that is. */
  function settle() {
    lower = 0;
    if (kind !== "stack") return;
    pile(0, -height * 0.51);
    const top =
      Math.min(...papers.map(({ el }) => el.getBoundingClientRect().top)) - stage.getBoundingClientRect().top;
    lower = Math.max(0, row.offsetTop + row.offsetHeight + 14 - story.offsetTop - top);
  }
  function measure() {
    lay();
    settle();
    const { from: top, length } = scenes.story;
    const at = (p: number) => top + (p / END) * length;
    const quietLength = scenes.quiet.length;
    const quietTop = spot(scenes.quiet.from);
    const after = (name: Name) => {
      const { from, length: whole } = body(scenes[name]);
      return { from: spot(scenes[name].from) + from - scenes[name].from, length: whole };
    };
    /** While its own part of the page is at rest. */
    const during = (el: HTMLElement) => {
      const part = el.closest("section") ?? el;
      const at0 = spot(downPage(part));
      return { from: at0 - height * 0.2, to: at0 + Math.max(0, part.offsetHeight - height) + height * 0.12 };
    };
    const sky = after("day");
    const net = after("web");
    const sheet = after("notes");
    const [caret, lens, cost] = [stopAt("caret"), stopAt("lens"), stopAt("cost")];
    stops = [
      { box: boxOf(stopAt("hero")), from: -Infinity, to: height * 0.1 },
      { box: boxOf(stopAt("place")), from: at(0.125), to: at(0.19) },
      { box: inMemory, from: at(0.34), to: at(asked(0, 0.2)) },
      ...asks.flatMap(({ ink }, i): ReadonlyArray<Stop> => [
        { box: inkEnd(ink, false), from: at(asked(i, 0.425)), to: at(asked(i, 0.435)), gone: true },
        { box: inkEnd(ink, true), from: at(asked(i, 0.815)), to: at(asked(i, 0.825)) },
        {
          box: inMemory,
          from: at(asked(i, 0.97)),
          to: at(i === asks.length - 1 ? SAVE.go : asked(i + 1, 0.2)),
        },
      ]),
      { box: inkEnd(saves, false), from: at(SAVE.there), to: at(SAVE.write), gone: true },
      { box: inkEnd(saves, true), from: at(SAVE.wrote), to: at(SAVE.leave) },
      { box: inMemory, from: at(SAVE.home), to: at(SEND.from) },
      {
        box: boxOf(stopAt("quiet")),
        from: quietTop + quietLength * 0.76,
        to: quietTop + quietLength * 1.04,
        pop: true,
      },
      {
        box: notes.pen,
        from: sheet.from - height * 0.42,
        to: sheet.from + sheet.length + height * 0.04,
      },
      {
        box: boxOf(caret),
        ...during(caret),
        hidden: () => document.activeElement?.id === "find",
      },
      {
        box: boxOf(web.hub),
        from: net.from - height * 0.2,
        to: net.from + net.length + height * 0.04,
      },
      {
        box: boxOf(day.sun),
        from: sky.from - height * 0.12,
        to: sky.from + sky.length + height * 0.04,
      },
      { box: boxOf(lens), ...during(lens) },
      { box: boxOf(cost), ...during(cost) },
      { box: () => last, from: spot(scenes.close.from) - height * 0.02, to: Infinity },
    ];
  }
  function put({ left, top, width: w, height: h }: Box, shown: boolean) {
    // It falls into place once, when the page opens.
    const since = still ? 1 : progress(performance.now() - born, 620, 1320);
    const bounce = since >= 1 ? 0 : Math.abs(Math.cos(since * Math.PI * 2.5)) * (1 - since) ** 1.7;
    dot.style.opacity = shown && since > 0 ? "1" : "0";
    dot.style.transform = `translate3d(${left}px,${top - bounce * height * 0.62}px,0) scale(${w / 100},${h / 100})`;
    dot.style.borderRadius = `50px / ${Math.min(50, (50 * w) / (h || 1))}px`;
  }
  function follow(at: number) {
    const i = Math.max(
      0,
      stops.findLastIndex((stop) => at >= stop.from),
    );
    const here = stops[i];
    const next = stops[i + 1];
    if (!here) return;
    if (!next || at <= here.to) return put(here.box(), !here.hidden?.());
    if (here.gone) return put(here.box(), false);
    const to = next.box();
    if (next.pop) {
      const t = easeOut(progress(at, next.from - height * 0.16, next.from));
      const r = (to.width / 2) * t * (1 + 0.5 * Math.sin(t * Math.PI));
      return put(round(to.left + to.width / 2, to.top + to.height / 2, r), t > 0);
    }
    const from = here.box();
    const t = easeInOut(progress(at, here.to, next.from));
    // It stretches a little along the way, as anything quick does.
    const far = Math.hypot(to.left - from.left, to.top - from.top);
    const squash = 1 - Math.min(0.22, far / 2600) * Math.sin(t * Math.PI);
    const [w, h] = [lerp(from.width, to.width, t), lerp(from.height, to.height, t)];
    put(
      {
        left: lerp(from.left, to.left, t) + Math.sin(t * Math.PI) * (to.top - from.top) * 0.12,
        top: lerp(from.top, to.top, t),
        width: w * squash,
        height: h * (2 - squash),
      },
      true,
    );
  }

  function frame(time: number) {
    raf = 0;
    const spent = Math.min(50, time - before || 16);
    before = time;
    const step = 1 - Math.exp(-spent / TAU);
    const gap = scrollY - eased;
    eased = Math.abs(gap) < 0.4 ? scrollY : eased + gap * step;
    pointer.on =
      Math.abs(pointer.to - pointer.on) < 0.005 ? pointer.to : lerp(pointer.on, pointer.to, step * 0.7);
    const [gx, gy] = [
      pointer.to ? (pointer.x / width - 0.5) * 2 : 0,
      pointer.to ? (pointer.y / height - 0.5) * 2 : 0,
    ];
    pointer.tx = lerp(pointer.tx, gx, step * 0.5);
    pointer.ty = lerp(pointer.ty, gy, step * 0.5);
    let playing = false;
    for (const name of NAMES) {
      const { from, hold } = scenes[name];
      const seen = scrollY > from - height * 1.05 && scrollY < from + hold + height * 1.05;
      playing = clocks[name].tick(spent, beatOf(scenes[name]), seen) || playing;
    }
    const at = storyAt();
    if (at < END + 0.25) scene(Math.min(END, Math.max(0, at)), progress(eased, 0, story.offsetTop));
    calm();
    web.draw(seenBy("web"), body(scenes.web));
    notes.draw(seenBy("notes"), body(scenes.notes));
    day.draw(seenBy("day"), body(scenes.day));
    finale();
    onFrame();
    follow(along());
    for (const { name, pin } of titles) {
      const gone = (clocks[name].played * scenes[name].length) / height;
      pin.style.setProperty("--title", String(1 - progress(gone, 0.12, 0.3)));
      pin.style.setProperty("--rest", String(progress(gone, 0.24, 0.42)));
    }
    const settling =
      pointer.on !== pointer.to || Math.abs(pointer.tx - gx) + Math.abs(pointer.ty - gy) > 0.004;
    if (playing || eased !== scrollY || settling || time - born < 1500) ask();
  }
  function ask() {
    if (raf === 0) raf = requestAnimationFrame(frame);
  }

  function colour() {
    cloud.ink = end.ink = getComputedStyle(root).getPropertyValue("--ink").trim();
  }
  /** All of it at once, for a page that stays still. */
  function finish() {
    scene(END, 1);
    finale();
  }
  const ruler = document.createElement("i");
  ruler.style.cssText = "position:fixed;top:0;visibility:hidden;pointer-events:none";
  document.body.append(ruler);
  const screenOf = (unit: "svh" | "lvh") => {
    ruler.style.height = `100${unit}`;
    return ruler.offsetHeight || innerHeight;
  };
  function size() {
    // A phone's bars fold away as you scroll, and its keyboard opens. Neither moves the page under the reader.
    const [small, large] = [screenOf("svh"), screenOf("lvh")];
    if (root.clientWidth === width && small === height && large === tall) return;
    width = root.clientWidth;
    height = small;
    tall = large;
    const shape = layoutOf(width, height);
    const turned = kind !== shape.kind;
    kind = shape.kind;
    wide = kind === "wide";
    page = shape.page.width;
    centre = shape.page.left + page / 2;
    aside = centre - width / 2;
    drop = kind === "book" ? height * 0.07 : 0;
    path = tracks(wide);
    paper = Math.min(height * 0.4, page * (wide ? 0.25 : 0.74));
    root.style.setProperty("--pw", `${paper}px`);
    machine = wide ? paper : Math.min(paper, height * 0.342);
    for (const el of [...papers.map(({ el }) => el), ...extras]) el.style.fontSize = `${paper / 42}px`;
    for (const { el } of outs) el.style.fontSize = `${machine / 42}px`;
    cloud.size(width, height);
    end.size(width, height);
    web.size(shape);
    notes.size(shape);
    day.size(shape);
    colour();
    sources = print();
    lay();
    if (still) return finish();
    measure();
    if (resting) back(resting, turned);
    ask();
  }

  /** Where the page last came to rest. Folding or opening a phone moves everything, and the reader stays where they were. */
  const rests = [...document.querySelectorAll<HTMLElement>(".hero, .beat, main > .sec, .lfoot")].map(
    (el) => ({
      el,
      top: 0,
    }),
  );
  type Rest = (typeof rests)[number];
  let resting: Rest | undefined;
  const nearest = () => rests.findLast(({ top }) => top < scrollY + tall * 0.3);
  function back(to: Rest, turned: boolean) {
    if (to !== nearest() || !to.el.matches(".sec")) scrollTo({ top: to.top, behavior: "instant" });
    eased = scrollY;
    if (turned) one("main").animate([{ opacity: 0 }, { opacity: 1 }], { duration: 380, easing: "ease-out" });
  }

  size();
  addEventListener("resize", size);
  new MutationObserver(() => {
    colour();
    if (still) finish();
    else ask();
  }).observe(root, { attributes: true, attributeFilter: ["data-theme"] });
  if (!still) {
    let was = scrollY;
    addEventListener(
      "scroll",
      () => {
        if (scrollY !== was) down = scrollY > was;
        was = scrollY;
        // Folding a phone scrolls the page by itself, which isn't the reader going anywhere.
        if (root.clientWidth === width) resting = nearest();
        ask();
      },
      { passive: true },
    );
    addEventListener(
      "pointermove",
      (event) => {
        if (event.pointerType !== "mouse") return;
        [pointer.x, pointer.y, pointer.to] = [event.clientX, event.clientY, 1];
        ask();
      },
      { passive: true },
    );
    root.addEventListener("pointerleave", () => {
      pointer.to = 0;
      ask();
    });
    void document.fonts.ready.then(() => {
      sources = print();
      measure();
      ask();
    });
  }
  return {
    changed: () => {
      if (!still) ask();
    },
  };
}
