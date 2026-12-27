// One day, scrubbed by scroll: the amber dot crosses the sky as the sun, the clock runs, and each stop has its own screen.
import type { Layout } from "./layout.ts";
import { easeInOut, easeOut, lerp, one, progress } from "./math.ts";

/** How much longer the last moment stays, in moments. */
const LAST = 0.75;

/** On a phone, how much each screen may grow by width: a narrow one has room to spare. */
const GROW: Readonly<Record<string, number>> = { phone: 1.55, tablet: 1.3, laptop: 1.13 };

export interface Day {
  readonly size: (layout: Layout) => void;
  readonly draw: (scrolled: number, pinned: { readonly from: number; readonly length: number }) => void;
  readonly section: HTMLElement;
  readonly sun: HTMLElement;
}

export function startDay(): Day {
  const section = one(".day");
  const sun = one(".sun", section);
  const way = one(".sky", section).querySelector("path");
  const digits = [...section.querySelectorAll<HTMLElement>(".clock b")];
  const moments = [...section.querySelectorAll<HTMLElement>("li")].map((el) => {
    const [hours = 0, minutes = 0] = one("time", el).textContent.split(":").map(Number);
    return {
      at: hours * 60 + minutes,
      told: one(".told", el),
      shown: one(".shown", el),
      slot: one(".slot", el),
      after: one(".after", el),
      screen: el.querySelector<HTMLElement>(".laptop"),
    };
  });
  let [width, height, wide] = [0, 0, true];
  /** How far a screen slides out as the next one comes. */
  let slide = 0;

  /** The sun's place at `t`, from morning to night. */
  const sky = (t: number) => {
    const [low, high] = wide ? [0.36, 0.15] : [0.235, 0.135];
    return { x: lerp(0.07, 0.93, t) * width, y: lerp(low, high, 4 * t * (1 - t)) * height };
  };

  function draw(scrolled: number, { from, length }: { readonly from: number; readonly length: number }) {
    if (scrolled < from - height || scrolled > from + length + height) return;
    const turned = progress(scrolled, from, from + length) * (moments.length - 1 + LAST);
    const whole = Math.min(moments.length - 1, Math.floor(turned));
    const next = Math.min(moments.length - 1, whole + 1);
    const moved = easeInOut(progress(turned - whole, 0.5, 1));
    const at = whole + (next - whole) * moved;
    const minutes = Math.round(lerp(moments[whole]?.at ?? 0, moments[next]?.at ?? 0, moved));
    const clock = `${String(Math.floor(minutes / 60)).padStart(2, "0")}${String(minutes % 60).padStart(2, "0")}`;
    for (const [i, digit] of digits.entries())
      if (digit.textContent !== clock[i]) digit.textContent = clock[i] ?? "";
    for (const [i, { told, shown, slot, after, screen }] of moments.entries()) {
      const off = i - at;
      const far = Math.abs(off);
      const near = far < 1;
      told.style.visibility = shown.style.visibility = near ? "" : "hidden";
      if (!near) continue;
      told.style.opacity = String(progress(1 - far * 2.3, 0, 1));
      told.style.transform = `translate3d(0,${off * 54}px,0)`;
      // The next screen comes up from the ground as the last one leaves over it.
      shown.style.opacity = String(progress(1 - far * 1.35, 0, 0.5));
      shown.style.transform = `translate3d(${off * slide}px,${(1 - Math.cos(off * Math.PI * 0.5)) * height * 0.1}px,0) rotate(${off * 5}deg) scale(${1 - far * 0.12})`;
      const wrote =
        i === 0
          ? progress(scrolled, from - height * 0.25, from + height * 0.1)
          : progress(turned, i + 0.02, i + 0.26);
      slot.style.clipPath = `inset(-1% ${(1 - easeInOut(wrote)) * 100}% -1% 0 round .28em)`;
      after.style.opacity = String(progress(turned, i + 0.24, i + 0.36));
      screen?.style.setProperty("--lid", `${Math.min(0, -easeOut(progress(off, 0, 0.8)) * 74)}deg`);
    }
    const { x, y } = sky(at / (moments.length - 1));
    sun.style.transform = `translate3d(${x}px,${y}px,0) translate(-50%,-50%)`;
  }

  function size({ kind: how, width: w, height: h, page }: Layout) {
    [width, height, wide] = [w, h, how === "wide"];
    slide = wide ? w * 0.2 : page.width * (how === "book" ? 0.35 : 0.7);
    const points = Array.from({ length: 41 }, (_, i) => sky(i / 40));
    way?.setAttribute("d", `M${points.map(({ x, y }) => `${x.toFixed(1)} ${y.toFixed(1)}`).join("L")}`);
    for (const { told, shown } of moments) {
      const dev = one(".dev", shown);
      const kind = dev.classList[2] ?? "";
      const em = wide
        ? Math.min(h * 0.0128, w * 0.0088) * (kind === "phone" ? 1.2 : 1)
        : page.width * 0.0184 * (GROW[kind] ?? 1);
      dev.style.fontSize = `${em}px`;
      if (wide) continue;
      // Never over the words above it, however short the phone. In a book they're on the other page.
      const tall = dev.offsetHeight - one(".screen", dev).offsetTop;
      const top = how === "book" ? h * 0.24 : told.offsetTop + told.offsetHeight;
      const room = shown.offsetTop + shown.offsetHeight - top - 22;
      if (tall > room) dev.style.fontSize = `${(em * room) / tall}px`;
    }
  }
  return { size, draw, section, sun };
}
