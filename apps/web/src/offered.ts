// Files picked or dropped that may be a passport or an ID. They wait here, in this tab's memory, while the person says
// which: locked (components/AddLocked.tsx), or added like any other file. Until then nothing of them is sent.
import { useSyncExternalStore } from "react";

import type { CompanyView } from "./companies.ts";

export interface Offered {
  readonly file: File;
  /** The company it was picked for, which gets it if it isn't locked. Without one it's for their own record. */
  readonly company: CompanyView | undefined;
}

const none: ReadonlyArray<Offered> = [];
let files = none;
const listeners = new Set<() => void>();
const set = (next: ReadonlyArray<Offered>) => {
  files = next;
  for (const listener of listeners) listener();
};

export const offer = (more: ReadonlyArray<File>, company?: CompanyView) =>
  set([...files, ...more.map((file) => ({ file, company }))]);
/** The first is dealt with, or another is picked in its place. */
export const settle = (instead?: File) =>
  set([...(instead ? [{ file: instead, company: files[0]?.company }] : []), ...files.slice(1)]);
/** What was still waiting when the person left: none of it is kept. */
export function forgetOffered(): ReadonlyArray<Offered> {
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
