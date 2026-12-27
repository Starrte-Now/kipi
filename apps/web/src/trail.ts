import type { AnyRouter } from "@tanstack/react-router";

import { jsonObject } from "./decode.ts";
import { placeIn } from "./place.ts";
import type { Place } from "./place.ts";

/** The page someone was on before this one. */
export interface Before {
  readonly pathname: string;
  /** What Home was showing, when it was Home. */
  readonly place?: Place;
}

const KEY = "kipi:trail";
const MOST = 50;
let trail: Map<string, Before> | undefined;

function kept(): Map<string, Before> {
  if (trail) return trail;
  trail = new Map();
  try {
    for (const [key, value] of Object.entries(
      jsonObject(JSON.parse(sessionStorage.getItem(KEY) ?? "{}")) ?? {},
    )) {
      const { pathname, place } = jsonObject(value) ?? {};
      const at = jsonObject(place);
      if (typeof pathname === "string") trail.set(key, { pathname, ...(at && { place: placeIn(at) }) });
    }
  } catch {}
  return trail;
}

/** Where each page was gone to from, kept for this tab, so the way back can say where it goes. */
export function followTrail(router: AnyRouter): void {
  router.subscribe("onBeforeNavigate", ({ fromLocation, toLocation }) => {
    const { __TSR_key: to, __TSR_index: at } = toLocation.state;
    if (!fromLocation || to === undefined) return;
    const pages = kept();
    // Gone back to, it was come to from where it was before.
    if (pages.has(to)) return;
    const { __TSR_key: from, __TSR_index: was } = fromLocation.state;
    const before =
      at === was
        ? pages.get(from ?? "")
        : at === was + 1
          ? {
              pathname: fromLocation.pathname,
              ...(fromLocation.pathname === "/" && { place: placeIn(fromLocation.search) }),
            }
          : undefined;
    if (!before) return;
    pages.set(to, before);
    const last = [...pages].slice(-MOST);
    trail = new Map(last);
    try {
      sessionStorage.setItem(KEY, JSON.stringify(Object.fromEntries(last)));
    } catch {}
  });
}

export const beforeThis = (key: string | undefined): Before | undefined =>
  key === undefined ? undefined : kept().get(key);
