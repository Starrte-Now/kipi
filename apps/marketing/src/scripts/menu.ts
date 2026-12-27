import { one } from "./math.ts";

/** The use case or the role's button that `target` is part of. */
const find = (target: EventTarget | null) =>
  target instanceof Element ? target.closest<HTMLElement>(".role > button, [data-get]") : null;

/** Pointing at a role opens what Kipi does for them, and pointing at one of those shows an example of it. The pointer has to
    rest on it, so crossing the list to get to the example doesn't change it. */
function startUses() {
  const uses = one(".uses");
  const roles = [...uses.querySelectorAll<HTMLElement>(".role")];
  const view = one(".view", uses);
  const setOpen = (open: Element | null) => {
    for (const role of roles) {
      role.classList.toggle("on", role === open);
      one("button", role).setAttribute("aria-expanded", String(role === open));
    }
  };
  const show = (target: HTMLElement | null) => {
    const role = target?.closest(".role");
    if (!target || !role) return;
    setOpen(role);
    // A role opens at the use case you last looked at there.
    const link = target.dataset["get"] === undefined ? one("[data-get].on", role) : target;
    for (const other of role.querySelectorAll("[data-get]")) other.classList.toggle("on", other === link);
    view.setAttribute("href", link.getAttribute("href") ?? "/use-cases");
    one(".me", view).textContent = one("span", link).textContent;
    one(".got", view).textContent = link.dataset["get"] ?? "";
  };
  let resting: ReturnType<typeof setTimeout> | undefined;
  let over: Element | null = null;
  // Moves, not what happens to be under a pointer that's still, which the keyboard may have opened the menu beneath.
  uses.addEventListener("pointermove", ({ target, pointerType, movementX }) => {
    const link = find(target);
    if (pointerType !== "mouse") return;
    // The way from a role to its use cases can cross the role below, so one doesn't open while you're heading right.
    const crossing = movementX > 0 && link?.matches("button") === true;
    if (link === over && !crossing) return;
    over = link;
    clearTimeout(resting);
    resting = setTimeout(() => show(link), 70);
  });
  uses.addEventListener("pointerleave", () => {
    clearTimeout(resting);
    over = null;
  });
  // Only the keyboard's focus: a press gets here before its click, and would move what's being pressed.
  uses.addEventListener("focusin", ({ target }) => {
    if (target instanceof Element && target.matches(":focus-visible")) show(find(target));
  });
  // A finger can't point, so where there's room for the example, the first tap shows it and the next one opens the page.
  const roomy = () => view.offsetHeight > 0;
  let tapped: HTMLElement | null = null;
  uses.addEventListener("pointerdown", ({ target, pointerType }) => {
    const link = target instanceof Element ? target.closest<HTMLElement>("[data-get]:not(.on)") : null;
    tapped = pointerType === "touch" && roomy() ? link : null;
  });
  uses.addEventListener("click", (event) => {
    const link = find(event.target);
    if (link?.matches("button") === true) {
      // On a phone the list opens in place, so pressing it again folds it away.
      if (!roomy() && link.closest(".role.on")) setOpen(null);
      else show(link);
      return;
    }
    if (!tapped || link !== tapped) return;
    event.preventDefault();
    show(tapped);
    tapped = null;
  });
}

/** A mouse opens the menu by pointing at it, and leaving closes it again. Clicking it as well keeps it open. */
function openOnHover(menu: HTMLDetailsElement) {
  const summary = one("summary", menu);
  let hovered = false;
  let leaving: ReturnType<typeof setTimeout> | undefined;
  summary.addEventListener("pointerenter", ({ pointerType }) => {
    if (pointerType !== "mouse" || menu.open) return;
    hovered = true;
    menu.open = true;
  });
  menu.addEventListener("pointerenter", () => clearTimeout(leaving));
  // The way to the list can clip another link in the header, so leaving takes a moment.
  menu.addEventListener("pointerleave", () => {
    clearTimeout(leaving);
    leaving = setTimeout(() => {
      if (hovered && !one("nav", menu).contains(document.activeElement)) menu.open = false;
    }, 200);
  });
  summary.addEventListener("click", (event) => {
    if (hovered && menu.open && event.detail > 0) event.preventDefault();
    hovered = false;
  });
  menu.addEventListener("toggle", () => {
    if (!menu.open) hovered = false;
  });
}

/** The use cases open from the header. A press anywhere else, Escape, or going on down the page closes them. */
export function startMenu() {
  startUses();
  const menu = one("details.menu");
  if (!(menu instanceof HTMLDetailsElement)) return;
  openOnHover(menu);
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
