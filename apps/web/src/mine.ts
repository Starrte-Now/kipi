import { useSyncExternalStore } from "react";

import type { Copied } from "./asking.ts";
import { jsonObject } from "./decode.ts";
import { remembered } from "./record.ts";

// What someone does with Home on this device: the names they hid, and what they copied. Neither says a word of the
// record here, since this outlives a sign-out: a name is kept as a number it can be matched by, and a copy as its place.

interface Mine {
  readonly hidden: ReadonlyArray<number>;
  readonly copied: ReadonlyArray<Copied>;
}

const NOTHING: Mine = { hidden: [], copied: [] };
const MOST = 6;
const keyOf = () => `kipi:home:${remembered() ?? ""}`;
const listeners = new Set<() => void>();
let read: { readonly key: string; readonly mine: Mine } | undefined;

/** FNV-1a. It only has to tell one name from another. */
export const markOf = (name: string) =>
  [...new TextEncoder().encode(name.toLowerCase())].reduce(
    (sum, byte) => Math.imul(sum ^ byte, 16_777_619) >>> 0,
    2_166_136_261,
  );

const copiedIn = (value: unknown): ReadonlyArray<Copied> => {
  const one = jsonObject(value);
  const { id, field } = one ?? {};
  return typeof id === "string" && typeof field === "string" ? [{ id, field }] : [];
};

function parse(text: string | null): Mine {
  try {
    const { hidden, copied } = jsonObject(JSON.parse(text ?? "{}")) ?? {};
    return {
      hidden: Array.isArray(hidden) ? hidden.filter((one) => typeof one === "number") : [],
      copied: Array.isArray(copied) ? copied.flatMap(copiedIn) : [],
    };
  } catch {
    return NOTHING;
  }
}

function mine(): Mine {
  const key = keyOf();
  if (read?.key === key) return read.mine;
  let text: string | null = null;
  try {
    text = localStorage.getItem(key);
  } catch {}
  read = { key, mine: parse(text) };
  return read.mine;
}

function keep(next: Mine) {
  const key = keyOf();
  read = { key, mine: next };
  try {
    localStorage.setItem(key, JSON.stringify(next));
  } catch {}
  for (const listener of listeners) listener();
}

export function hideName(name: string) {
  const { hidden, copied } = mine();
  keep({ hidden: [...new Set([...hidden, markOf(name)])], copied });
}

export function showName(name: string) {
  const { hidden, copied } = mine();
  keep({ hidden: hidden.filter((one) => one !== markOf(name)), copied });
}

export function carriedOff({ id, field }: Copied) {
  const { hidden, copied } = mine();
  const rest = copied.filter((one) => one.id !== id || one.field !== field);
  keep({ hidden, copied: [{ id, field }, ...rest].slice(0, MOST) });
}

const subscribe = (listener: () => void) => {
  listeners.add(listener);
  return () => listeners.delete(listener);
};
export const useMine = () => useSyncExternalStore(subscribe, mine, () => NOTHING);
