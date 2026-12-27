import { startLens } from "./lens.ts";
import { one } from "./math.ts";
import { startPlans } from "./plans.ts";
import { startSearch } from "./search.ts";
import { startStory } from "./story.ts";
import { startMenu } from "./menu.ts";
import { startSwipe } from "./swipe.ts";
import { startWheel } from "./wheel.ts";
import { startTheme } from "./theme.ts";

// A phone on its side is too short for a pinned scene, so there the page stays still too.
const SHORT = matchMedia("(orientation: landscape) and (max-height: 480px)");
const short = SHORT.matches;
const still = short || matchMedia("(prefers-reduced-motion: reduce)").matches;
document.documentElement.classList.toggle("calm", still);

let across = innerWidth;
addEventListener("resize", () => {
  // Turning the phone, not its keyboard opening.
  if (innerWidth !== across && SHORT.matches !== short) location.reload();
  across = innerWidth;
});

startTheme(still);
startMenu();
if (!still) {
  startWheel();
  startSwipe();
}

let changed = () => {};
const lens = startLens(still, () => changed());
const plans = startPlans(still);
const story = startStory(still, () => {
  lens.onScroll();
  plans.onScroll();
});
changed = story.changed;
startSearch(still, story.changed);

const nav = one(".lnav");
const shade = () => nav.classList.toggle("on", scrollY > 24);
addEventListener("scroll", shade, { passive: true });
shade();
