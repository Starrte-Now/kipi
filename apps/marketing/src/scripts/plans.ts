// The two plans, drawn as notes. Dots fill each card from the ground up when you get to it: Free stops at its 300th.
import { easeInOut, one, play } from "./math.ts";

export function startPlans(still: boolean): { readonly onScroll: () => void } {
  const plans = one(".plans");
  const fields = [...plans.querySelectorAll<HTMLElement>(".field")];
  const fill = (full: number) => {
    for (const el of fields) el.style.setProperty("--full", String(full));
  };
  let filled = still;
  if (!still) fill(0);
  return {
    onScroll: () => {
      if (filled || (plans.closest("section") ?? plans).getBoundingClientRect().top > innerHeight * 0.4)
        return;
      filled = true;
      play(1.6, (t) => fill(easeInOut(t)));
    },
  };
}
