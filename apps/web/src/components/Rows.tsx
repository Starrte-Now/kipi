import type { Mark } from "@kipi/core";
import { ArrowsClockwise, ArrowsLeftRight, Check, Circle, WarningCircle } from "@phosphor-icons/react";
import type { Icon } from "@phosphor-icons/react";

import { Hint } from "./Hint.tsx";

const MARKS: Record<Mark, { readonly icon: Icon; readonly label: string }> = {
  checked: { icon: Check, label: "Checked" },
  wrong: { icon: WarningCircle, label: "Looks wrong" },
  unproven: { icon: Circle, label: "Not checked or not proven" },
  stale: { icon: ArrowsClockwise, label: "Checked over a year ago, or expiring soon" },
  conflict: { icon: ArrowsLeftRight, label: "Conflicts with another note" },
};

export const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;

/** A note's title morphs between pages under this name (styles.css, view transitions). Ids start with a digit. */
export const titleTransition = (noteId: string) => ({
  viewTransitionName: `n${noteId}`,
  viewTransitionClass: "title",
});

/** The note whose title heads the page being left, which is still on screen while the next one first renders. */
export const titleLeft = () => document.querySelector("h1")?.style.viewTransitionName;

/** One drawing before and after, so nothing is swapped: the ring fills, then the check is drawn on it. */
const Tick = ({ done }: { readonly done: boolean }) => (
  <svg className="settling" viewBox="0 0 20 20" data-done={done || undefined} aria-hidden>
    <circle className="ring" cx="10" cy="10" r="8" />
    <circle className="fill" cx="10" cy="10" r="9" />
    <path d="M6.2 10.4 8.9 13 13.9 7.6" pathLength={1} />
  </svg>
);

/** `settles`: where a value is being checked, so being right is something that happens in front of someone. */
export function MarkIcon({ mark, settles = false }: { readonly mark: Mark; readonly settles?: boolean }) {
  const { icon: Glyph, label } = MARKS[mark];
  const settling = settles && (mark === "unproven" || mark === "checked");
  return (
    <Hint hint={label} render={<span className="mark-icon" role="img" aria-label={label} />}>
      {settling ? (
        <Tick done={mark === "checked"} />
      ) : (
        <Glyph size={20} weight={mark === "checked" ? "bold" : "regular"} />
      )}
    </Hint>
  );
}
