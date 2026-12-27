// A swipe moves one stop, however hard it is. The browser is told to stop at every one (scroll-snap-stop), but Chrome
// passes one on a very fast flick, so while a finger is down only the stops on either side can be landed on. Safari does
// stop at every one, and jumps back if they change under a finger, so this is only for browsers built on Chrome.
export function startSwipe() {
  if (!("onscrollsnapchange" in window)) return;
  const parts = [
    ...document.querySelectorAll<HTMLElement>(".hero, .beat, main > .sec, #pricing h2, .plan.pro, .lfoot"),
  ];
  let after: ReturnType<typeof setTimeout> | undefined;
  const all = () => {
    clearTimeout(after);
    for (const { style } of parts) style.scrollSnapAlign = "";
  };
  addEventListener(
    "touchstart",
    ({ touches }) => {
      if (touches.length > 1) return;
      clearTimeout(after);
      // Where the plans are stacked, pricing is two stops: its title and Pro.
      const stops = parts.filter((el) => getComputedStyle(el).scrollSnapStop === "always");
      const tops = stops.map((el) => Math.abs(el.getBoundingClientRect().top));
      const here = tops.indexOf(Math.min(...tops));
      for (const [i, { style }] of stops.entries())
        style.scrollSnapAlign = Math.abs(i - here) > 1 ? "none" : "";
    },
    { passive: true },
  );
  addEventListener("scrollend", all);
  // A tap doesn't scroll, and not every browser says when scrolling ends.
  addEventListener("touchend", () => (after = setTimeout(all, 1500)), { passive: true });
}
