// The divider between what you see and what Claude sees. It opens when you get to it, then it's yours to drag.
import { easeInOut, inputAt, lerp, one, play, progress } from "./math.ts";

const EDGE = 34;

export function startLens(still: boolean, changed: () => void): { readonly onScroll: () => void } {
  const lens = one(".lens");
  const range = inputAt("input", lens);
  const hidden = [...lens.querySelectorAll<HTMLElement>(".no")];
  const grab = one(".grab", lens);
  const notes = one(".claude dl", lens);
  /** Nearly all the way across, just before the first note, so what's hidden is what you see. Never at a phone's own edge,
      where a drag goes back a page. */
  const rest = () => (Math.max(notes.offsetLeft / 2, EDGE - lens.offsetLeft) / lens.offsetWidth) * 100;
  /** How far from the divider the dot was taken hold of. */
  let off = 0;
  let held = still;

  const set = (percent: number) => {
    // Measured before anything is written, so the page is laid out once.
    const edge = (lens.offsetWidth * percent) / 100;
    const shown = hidden.map((el) => progress(el.offsetLeft + el.offsetWidth - edge, 0, el.offsetWidth));
    lens.style.setProperty("--x", `${percent}%`);
    for (const [i, el] of hidden.entries()) el.style.setProperty("--in", String(shown[i] ?? 1));
    range.value = String(percent);
  };

  range.addEventListener("input", () => {
    held = true;
    set(range.valueAsNumber);
    changed();
  });
  const drag = (event: PointerEvent) => {
    const box = lens.getBoundingClientRect();
    held = true;
    set(Math.min(100, Math.max(0, ((event.clientX - off - box.left) / box.width) * 100)));
    changed();
  };
  // touch-action: pan-y leaves vertical moves to the page, so only a sideways drag ever gets here on a phone.
  lens.addEventListener("pointerdown", (event) => {
    const onDot = event.target === grab;
    const { left, width } = grab.getBoundingClientRect();
    off = onDot ? event.clientX - left - width / 2 : 0;
    held ||= onDot;
    lens.setPointerCapture(event.pointerId);
    lens.classList.add("held");
    if (event.pointerType === "mouse" && !onDot) drag(event);
  });
  lens.addEventListener("lostpointercapture", () => lens.classList.remove("held"));
  lens.addEventListener("pointermove", (event) => {
    if (lens.hasPointerCapture(event.pointerId)) drag(event);
  });

  set(still ? rest() : 100);
  let opened = still;
  return {
    onScroll: () => {
      if (opened || (lens.closest("section") ?? lens).getBoundingClientRect().top > innerHeight * 0.4) return;
      opened = true;
      play(1.5, (t) => {
        if (held) return;
        set(lerp(100, rest(), easeInOut(t)));
        changed();
      });
    },
  };
}
