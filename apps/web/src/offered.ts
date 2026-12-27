// Files picked or dropped that may be a passport or an ID. They wait here, in this tab's memory, while the person says
// which: locked (components/AddLocked.tsx), or added like any other file. Until then nothing of them is sent.
import { useSyncExternalStore } from "react";

const none: ReadonlyArray<File> = [];
let files = none;
const listeners = new Set<() => void>();
const set = (next: ReadonlyArray<File>) => {
  files = next;
  for (const listener of listeners) listener();
};

export const offer = (more: ReadonlyArray<File>) => set([...files, ...more]);
/** The first is dealt with, or another is picked in its place. */
export const settle = (instead?: File) => set([...(instead ? [instead] : []), ...files.slice(1)]);
/** What was still waiting when the person left: none of it is kept. */
export function forgetOffered(): ReadonlyArray<File> {
  const left = files;
  set(none);
  return left;
}

export const useOffered = () =>
  useSyncExternalStore(
    (listener) => {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    () => files,
    () => none,
  );
