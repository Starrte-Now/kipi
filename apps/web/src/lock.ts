// The page's half of Kipi's lock (packages/core/src/lock.ts): asks a passkey for its key, seals before anything is sent
// and opens what comes back. A passkey's answer goes nowhere from here, not even to be checked: that it opens the lock
// is the check. What is opened is handed to whoever asked, who lets go of it (components/Locked.tsx).
import { Box, Lock, LOCK_SALT, Refusal, ulid, WrappingKey } from "@kipi/core";
import type { LockedDetails, LockedItem, LockedKind, SealedItem, WrappedLock } from "@kipi/core";

import { ask, errorOf, jsonPost } from "./ask.ts";
import type { Asked } from "./decode.ts";
import { decode } from "./decode.ts";
import { api } from "./record.ts";

const { type } = Refusal.$;

const PasskeySpec = type({ credentialId: "string", addedAt: "number", transports: "string[]" });
export type Passkey = Readonly<typeof PasskeySpec.infer>;

interface Held {
  /** The lock's key as each passkey opens it. None when nothing is locked, or nothing opens it any more. */
  readonly wraps: ReadonlyArray<WrappedLock>;
  readonly passkeys: ReadonlyArray<Passkey>;
}

/** Why nothing was locked or opened. */
export type Problem =
  | { readonly kind: "failed"; readonly why: string }
  /** One of theirs answered that can't open the lock yet, and these can. One restored from a backup has no date. */
  | { readonly kind: "other"; readonly openers: ReadonlyArray<Passkey> };

const failed = (why: string): Problem => ({ kind: "failed", why });
const BROKEN = failed("This couldn't be opened. Reload the page and try again.");
const NO_ANSWER = "No passkey answered";
/** Nothing weaker takes the lock's place. */
const CANNOT = "This device or passkey can't make the lock";

const HeldSpec = type({
  wraps: type({ credentialId: "string", lockId: "string", box: "string" }).array(),
  passkeys: PasskeySpec.array(),
});
const ItemSpec = type({ lockId: "string", details: "string", scan: "boolean" });

const refused = (asked: Exclude<Asked<unknown>, { kind: "ok" }>, offline: string): Problem =>
  failed(asked.kind === "offline" ? offline : errorOf(asked, "That didn't work. Try again."));

async function held(offline: string): Promise<Held | Problem> {
  const answer = await ask("/api/lock", undefined, decode(HeldSpec));
  if (answer.kind !== "ok") return refused(answer, offline);
  const { wraps, passkeys } = answer.value;
  return {
    wraps: wraps.flatMap(({ box: text, ...wrap }) => {
      const box = Box.of(text);
      return box ? [{ ...wrap, box }] : [];
    }),
    passkeys,
  };
}

const idBytes = (id: string) =>
  Uint8Array.from(atob(id.replaceAll("-", "+").replaceAll("_", "/")), (c) => c.charCodeAt(0));

const TRANSPORTS: ReadonlyArray<AuthenticatorTransport> = ["ble", "hybrid", "internal", "nfc", "usb"];

/** What the browser may ask for. One restored from another record's backup says nothing of how it's reached. */
const allowed = (ids: ReadonlyArray<string>, { passkeys }: Pick<Held, "passkeys">) =>
  ids.map((credentialId) => {
    const listed = passkeys.find((passkey) => passkey.credentialId === credentialId)?.transports ?? [];
    const transports = TRANSPORTS.filter((transport) => listed.includes(transport));
    return {
      type: "public-key" as const,
      id: idBytes(credentialId),
      ...(transports.length > 0 && { transports }),
    };
  });

/** One passkey check, which gives that passkey's key to the lock, or says why there is none. */
async function askPasskey(
  ids: ReadonlyArray<string>,
  from: Pick<Held, "passkeys">,
): Promise<WrappingKey | "unanswered" | "cannot"> {
  if (!("PublicKeyCredential" in globalThis)) return "cannot";
  const answer = await navigator.credentials
    .get({
      publicKey: {
        // Checked by nobody: the server is never shown this answer.
        challenge: crypto.getRandomValues(new Uint8Array(32)),
        allowCredentials: allowed(ids, from),
        userVerification: "required",
        extensions: { prf: { eval: { first: LOCK_SALT } } },
      },
    })
    .catch((error: unknown) => {
      if (error instanceof DOMException && error.name === "NotAllowedError") return null;
      throw error;
    });
  if (!(answer instanceof PublicKeyCredential)) return "unanswered";
  const secret = answer.getClientExtensionResults().prf?.results?.first;
  // The very bytes the browser gave, not a copy: making the key wipes them.
  return secret instanceof ArrayBuffer ? WrappingKey.from(answer.id, new Uint8Array(secret)) : "cannot";
}

const openersOf = ({ wraps, passkeys }: Held): ReadonlyArray<Passkey> =>
  passkeys.filter(({ credentialId }) => wraps.some((wrap) => wrap.credentialId === credentialId));

/** Opens the lock with a passkey. `openers` asks only for one that can, once another has answered. */
async function openLock(state: Held, openers: boolean, nothing: string): Promise<Lock | Problem> {
  const able = state.wraps.map(({ credentialId }) => credentialId);
  const all = new Set([...able, ...state.passkeys.map(({ credentialId }) => credentialId)]);
  const key = await askPasskey(openers ? able : [...all], state);
  if (key === "unanswered") return failed(`${NO_ANSWER}, so ${nothing}.`);
  if (key === "cannot") return failed(`${CANNOT}, so ${nothing}.`);
  const wrap = state.wraps.find(({ credentialId }) => credentialId === key.credentialId);
  if (!wrap) return { kind: "other", openers: openersOf(state) };
  return Lock.open(wrap, key).catch(() => BROKEN);
}

/** The first lock, made with whichever of their passkeys answers. Someone with none makes one first. */
async function makeLock(
  state: Held,
  nothing: string,
): Promise<{ readonly lock: Lock; readonly wrap: WrappedLock } | Problem> {
  let { passkeys } = state;
  if (passkeys.length === 0) {
    try {
      if (!(await globalThis.kipiAuth?.addPasskey())) return failed(`No passkey was made, so ${nothing}.`);
    } catch (error) {
      return failed(error instanceof Error ? error.message : `No passkey was made, so ${nothing}.`);
    }
    const now = await held(`You went offline, so ${nothing}.`);
    if ("kind" in now) return now;
    ({ passkeys } = now);
  }
  const key = await askPasskey(
    passkeys.map(({ credentialId }) => credentialId),
    { passkeys },
  );
  if (key === "unanswered") return failed(`${NO_ANSWER}, so ${nothing}.`);
  if (key === "cannot") return failed(`${CANNOT}, so ${nothing}.`);
  const lock = await Lock.make();
  return { lock, wrap: await lock.wrapFor(key) };
}

const NOT_SAVED = "nothing was saved or sent";

/** What is in the form, and the file picked for it. */
export interface Typed {
  readonly kind: LockedKind;
  readonly details: LockedDetails;
  readonly file: File | undefined;
}

const same = (a: Typed, b: Typed) =>
  a.kind === b.kind && a.file === b.file && JSON.stringify(a.details) === JSON.stringify(b.details);

/** One that was sealed, and the very request that keeps it. */
interface Sealed {
  readonly typed: Typed;
  readonly noteId: string;
  readonly request: RequestInit;
}

/** Locks what is typed on this device, under an id of its own. Nothing is sent yet. */
async function seal(typed: Typed, openers: boolean): Promise<Sealed | { readonly stopped: Problem }> {
  const { kind, details: written, file } = typed;
  const item: LockedItem = {
    details: written,
    scan: file ? { name: file.name, type: file.type, bytes: new Uint8Array(await file.arrayBuffer()) } : null,
  };
  const state = await held(`You're offline, so ${NOT_SAVED}.`);
  if ("kind" in state) return { stopped: state };
  const made = state.wraps.length === 0 ? await makeLock(state, NOT_SAVED) : undefined;
  if (made && "kind" in made) return { stopped: made };
  const lock = made?.lock ?? (await openLock(state, openers, NOT_SAVED));
  if (!(lock instanceof Lock)) return { stopped: lock };
  const noteId = ulid();
  let sealed: SealedItem;
  try {
    sealed = await lock.seal(noteId, item);
  } finally {
    lock.forget();
  }
  const { lockId, details, scan } = sealed;
  const wrap = made ? { ...made.wrap, box: made.wrap.box.text } : null;
  const expires = written.expires || null;
  const request = {
    method: "POST",
    headers: {
      "content-type": "application/octet-stream",
      "x-lock-item": JSON.stringify({ noteId, kind, expires, lockId, details: details.text, wrap }),
    },
    body: scan?.bytes ?? null,
  };
  return { typed, noteId, request };
}

/**
 * Locks one passport or ID and keeps it once, however many presses that takes. The record never writes over what it
 * has, so once an answer was lost, only the very same boxes go again under the same id. Anything typed since goes under
 * a new one, and what may have been kept before it is deleted after.
 */
export class Locking {
  /** The last one sent, for as long as it isn't known to be all there is. Its request holds only boxes. */
  #sent: Sealed | undefined;
  /** Every id the record may hold. */
  readonly #maybe = new Set<string>();

  /** `openers` asks only for a passkey that opens the lock. `remove` deletes a note, and says whether it's gone. */
  async lock(
    typed: Typed,
    remove: (noteId: string) => Promise<boolean>,
    openers = false,
  ): Promise<{ readonly noteId: string } | { readonly stopped: Problem }> {
    const now = this.#sent && same(this.#sent.typed, typed) ? this.#sent : await seal(typed, openers);
    if ("stopped" in now) return now;
    const { noteId, request } = now;
    const kept = await ask("/api/lock/items", request);
    if (kept.kind === "refused" && kept.status < 500) {
      this.#sent = undefined;
      return { stopped: refused(kept, "") };
    }
    this.#sent = now;
    this.#maybe.add(noteId);
    if (kept.kind !== "ok") return { stopped: refused(kept, "The connection was lost. Try again.") };
    for (const before of this.#maybe) {
      if (before === noteId) continue;
      if (!(await takeBack(before, remove)))
        return {
          stopped: failed(
            "This is locked, but the one sent before it is still there. Press the button again.",
          ),
        };
      this.#maybe.delete(before);
    }
    return { noteId };
  }
}

/** Deletes one that was sent, if the record has it. Says whether it's sure to be gone. */
async function takeBack(noteId: string, remove: (noteId: string) => Promise<boolean>): Promise<boolean> {
  const there = await ask(`/api/lock/items/${noteId}`, undefined, decode(ItemSpec));
  if (there.kind === "ok") return remove(noteId);
  return there.kind === "refused" && there.status === 404;
}

export interface Opened {
  readonly item: LockedItem;
  readonly lock: Lock;
  /** Their passkeys that can't open the lock yet. While it's open, one can be let in. */
  readonly others: ReadonlyArray<Passkey>;
}

const NOT_OPENED = "it stays locked";

/** Opens one item after a passkey check. The caller owns what comes back, and lets go of its lock. */
export async function openItem(noteId: string, openers = false): Promise<Opened | Problem> {
  const offline = "Go online to open it.";
  const [state, kept] = await Promise.all([
    held(offline),
    ask(`/api/lock/items/${noteId}`, undefined, decode(ItemSpec)),
  ]);
  if ("kind" in state) return state;
  if (kept.kind !== "ok") return refused(kept, offline);
  const { lockId } = kept.value;
  const wraps = state.wraps.filter((wrap) => wrap.lockId === lockId);
  if (wraps.length === 0)
    return failed("No passkey opens this any more, and Kipi can't either. Delete it, then type it in again.");
  const details = Box.of(kept.value.details);
  const scan = kept.value.scan ? await scanOf(noteId) : null;
  if (!details || scan === undefined) return failed("Part of it didn't load. Try again.");
  const lock = await openLock({ ...state, wraps }, openers, NOT_OPENED);
  if (!(lock instanceof Lock)) return lock;
  try {
    const able = new Set(wraps.map(({ credentialId }) => credentialId));
    return {
      item: await lock.openItem(noteId, { lockId, details, scan }),
      lock,
      others: state.passkeys.filter(({ credentialId }) => !able.has(credentialId)),
    };
  } catch {
    lock.forget();
    return BROKEN;
  }
}

/** Its scan's box. Nothing when it didn't arrive. */
async function scanOf(noteId: string): Promise<Box | undefined> {
  const res = await api(`/api/lock/items/${noteId}/scan`).catch(() => undefined);
  const bytes = res?.ok ? await res.arrayBuffer().catch(() => undefined) : undefined;
  return bytes && Box.of(new Uint8Array(bytes));
}

/** Lets one more of their passkeys open the lock that is open now. */
export async function letOpen(lock: Lock, others: ReadonlyArray<Passkey>): Promise<Problem | Passkey> {
  const key = await askPasskey(
    others.map(({ credentialId }) => credentialId),
    { passkeys: others },
  );
  if (key === "unanswered") return failed(`${NO_ANSWER}, so nothing changed.`);
  if (key === "cannot") return failed(`${CANNOT}, so nothing changed.`);
  const passkey = others.find(({ credentialId }) => credentialId === key.credentialId);
  if (!passkey) return failed("That passkey isn't one of your Kipi passkeys.");
  const wrap = await lock.wrapFor(key).catch(() => undefined);
  if (!wrap) return failed("It closed before that passkey answered. Open it and try again.");
  const added = await ask("/api/lock/wraps", jsonPost({ ...wrap, box: wrap.box.text }));
  return added.kind === "ok" ? passkey : refused(added, "You went offline, so nothing changed.");
}
