import { createContext } from "react";

import { PHONE } from "./motion.ts";

/** The line Home is asked on, which is the one place to look for anything. */
export const ASK = "ask";

/** Puts the cursor where Home, or the page someone is on, is asked. False on a page with no such line. */
export function askHere(): boolean {
  const line = document.querySelector<HTMLInputElement>(`#${ASK}`);
  if (!line) return false;
  line.focus({ preventScroll: true });
  line.select();
  // Where there's little room, what is found needs all of what is under it.
  line.parentElement?.scrollIntoView({ block: matchMedia(PHONE).matches ? "start" : "nearest" });
  return true;
}

/** Opens the list of keys, which the shell keeps, from where someone asked for it. */
export const OpenKeys = createContext<() => void>(() => undefined);
