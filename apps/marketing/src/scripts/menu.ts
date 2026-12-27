import { one } from "./math.ts";

/** Pointing at a use case in the list shows it on the right. The pointer has to rest on it, so crossing the list to get to
    what's on the right doesn't change it. */
function startUses() {
  for (const uses of document.querySelectorAll<HTMLElement>(".uses")) {
    const all = [...uses.querySelectorAll<HTMLElement>("[data-use], [data-view]")];
    const show = (target: EventTarget | null) => {
      const link = target instanceof Element ? target.closest<HTMLElement>("[data-use]") : null;
      const use = link?.dataset["use"];
      if (use)
        for (const { classList, dataset } of all)
          classList.toggle("on", (dataset["use"] ?? dataset["view"]) === use);
    };
    let resting: ReturnType<typeof setTimeout> | undefined;
    let over: Element | null = null;
    // Moves, not what happens to be under a pointer that's still, which the keyboard may have opened the menu beneath.
    uses.addEventListener("pointermove", ({ target, pointerType }) => {
      const link = target instanceof Element ? target.closest("[data-use]") : null;
      if (pointerType !== "mouse" || link === over) return;
      over = link;
      clearTimeout(resting);
      resting = setTimeout(() => show(link), 70);
    });
    uses.addEventListener("focusin", ({ target }) => show(target));
    // A finger can't point, so where there's room for both, the first tap shows it and the next one opens it.
    const views = one(".views", uses);
    let tapped: Element | null = null;
    uses.addEventListener("pointerdown", ({ target, pointerType }) => {
      const link = target instanceof Element ? target.closest("[data-use]:not(.on)") : null;
      tapped = pointerType === "touch" && views.offsetHeight > 0 ? link : null;
    });
    uses.addEventListener("click", (event) => {
      if (!tapped || !(event.target instanceof Node) || !tapped.contains(event.target)) return;
      event.preventDefault();
      show(tapped);
      tapped = null;
    });
  }
}

/** The use cases open from the header. A press anywhere else, Escape, or going on down the page closes them. */
export function startMenu() {
  startUses();
  const menu = one("details.menu");
  if (!(menu instanceof HTMLDetailsElement)) return;
  addEventListener("pointerdown", ({ target }) => {
    if (target instanceof Node && !menu.contains(target)) menu.open = false;
  });
  addEventListener("keydown", ({ key }) => {
    if (key !== "Escape" || !menu.open) return;
    menu.open = false;
    one("summary", menu).focus();
  });
  menu.addEventListener("click", (event) => {
    const { target } = event;
    if (target instanceof Element && target.closest("a") && !event.defaultPrevented) menu.open = false;
  });
  let from = 0;
  menu.addEventListener("toggle", () => {
    from = scrollY;
    one(".lnav").classList.toggle("open", menu.open);
  });
  addEventListener(
    "scroll",
    () => {
      if (menu.open && Math.abs(scrollY - from) > innerHeight / 2) menu.open = false;
    },
    { passive: true },
  );
}
