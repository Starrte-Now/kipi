// Kipi's lock: what someone types of their passport or ID is sealed in their own page, before anything is sent, with a
// key only their passkey gives back. All of its cryptography is here, on WebCrypto alone, so the browser and the tests
// run the same code. The server keeps what this makes and can open none of it.
import { type } from "arktype";

type Bytes = Uint8Array<ArrayBuffer>;
/** WebCrypto's own key, whichever of Node's or the browser's types are here. */
type Key = Awaited<ReturnType<typeof crypto.subtle.importKey>>;

const encoder = new TextEncoder();
const decoder = new TextDecoder("utf-8", { fatal: true });

/** What each passkey is asked to turn into its secret (WebAuthn PRF). Another salt is another secret, so it never changes. */
export const LOCK_SALT: Bytes = encoder.encode("kipi lock v1");
const WRAPPING = encoder.encode("kipi lock wrapping key v1");

const IV = 12;
const TAG = 16;
/** Typed details are padded to a multiple of this, so a box's length says nothing about a name's. */
const DETAILS_BLOCK = 1024;

/** The kinds the lock takes. */
export const LOCKED_KINDS = ["passport", "national-id"] as const;
export type LockedKind = (typeof LOCKED_KINDS)[number];

const Details = type({
  number: "string",
  givenNames: "string",
  surname: "string",
  birthDate: "string",
  issued: "string",
  expires: "string",
  nationality: "string",
});
/** What is typed. One left empty is an empty text. */
export type LockedDetails = typeof Details.infer;

const ScanLabel = type({ name: "string", type: "string" });
export interface LockedScan {
  readonly name: string;
  readonly type: string;
  readonly bytes: Bytes;
}

export interface LockedItem {
  readonly details: LockedDetails;
  readonly scan: LockedScan | null;
}

/**
 * Something sealed, which is safe to send and to keep. Its field is private so that no text or bytes can pass for one:
 * only sealing makes one, or reading one back.
 */
export class Box {
  readonly #sealed: Bytes;

  private constructor(sealed: Bytes) {
    this.#sealed = sealed;
  }

  static async seal(key: Key, plain: Bytes, context: string): Promise<Box> {
    const iv = crypto.getRandomValues(new Uint8Array(IV));
    const body = await crypto.subtle.encrypt(
      { name: "AES-GCM", iv, additionalData: encoder.encode(context) },
      key,
      plain,
    );
    const sealed = new Uint8Array(IV + body.byteLength);
    sealed.set(iv);
    sealed.set(new Uint8Array(body), IV);
    return new Box(sealed);
  }

  /** A box as it was kept, or nothing when it is too short to be one. Only opening it shows whether it's whole. */
  static of(kept: Bytes | string): Box | undefined {
    const sealed = typeof kept === "string" ? fromText(kept) : kept;
    return sealed && sealed.byteLength >= IV + TAG ? new Box(sealed) : undefined;
  }

  get bytes(): Bytes {
    return this.#sealed;
  }

  /** For a small one: base64url. */
  get text(): string {
    return btoa(String.fromCharCode(...this.#sealed))
      .replaceAll("+", "-")
      .replaceAll("/", "_")
      .replaceAll("=", "");
  }

  /** Fails unless it's the same key, the same context and not a byte was changed. */
  async open(key: Key, context: string): Promise<Bytes> {
    const iv = this.#sealed.subarray(0, IV);
    return new Uint8Array(
      await crypto.subtle.decrypt(
        { name: "AES-GCM", iv, additionalData: encoder.encode(context) },
        key,
        this.#sealed.subarray(IV),
      ),
    );
  }
}

function fromText(text: string): Bytes | undefined {
  if (!/^[\w-]+$/.test(text)) return undefined;
  try {
    return Uint8Array.from(atob(text.replaceAll("-", "+").replaceAll("_", "/")), (c) => c.charCodeAt(0));
  } catch {
    return undefined;
  }
}

const aesKey = (raw: Bytes) => crypto.subtle.importKey("raw", raw, "AES-GCM", false, ["encrypt", "decrypt"]);

/** One passkey's key to the lock. It never leaves the page it was made in, and opens only its own copy. */
export class WrappingKey {
  readonly credentialId: string;
  readonly #key: Key;

  private constructor(credentialId: string, key: Key) {
    this.credentialId = credentialId;
    this.#key = key;
  }

  /** `secret` is the passkey's PRF output for `LOCK_SALT`. It's wiped once the key is made. */
  static async from(credentialId: string, secret: Bytes): Promise<WrappingKey> {
    const base = await crypto.subtle.importKey("raw", secret, "HKDF", false, ["deriveKey"]);
    secret.fill(0);
    const key = await crypto.subtle.deriveKey(
      { name: "HKDF", hash: "SHA-256", salt: new Uint8Array(32), info: WRAPPING },
      base,
      { name: "AES-GCM", length: 256 },
      false,
      ["encrypt", "decrypt"],
    );
    return new WrappingKey(credentialId, key);
  }

  wrap(lockKey: Bytes, lockId: string): Promise<Box> {
    return Box.seal(this.#key, lockKey, `wrap|${lockId}|${this.credentialId}`);
  }

  unwrap(box: Box, lockId: string): Promise<Bytes> {
    return box.open(this.#key, `wrap|${lockId}|${this.credentialId}`);
  }
}

/** The lock's key as one passkey opens it. */
export interface WrappedLock {
  readonly lockId: string;
  readonly credentialId: string;
  readonly box: Box;
}

/** An item as the server keeps it. */
export interface SealedItem {
  readonly lockId: string;
  readonly details: Box;
  readonly scan: Box | null;
}

const itemContext = (lockId: string, noteId: string, part: "details" | "scan") =>
  `item|${lockId}|${noteId}|${part}`;

/** An open lock, in the page that opened it. Whoever holds one lets go of it with `forget`. */
export class Lock {
  /** Random and made with the key. Every seal names it, so a box can't be moved to another lock, note or part. */
  readonly id: string;
  readonly #key: Key;
  #raw: Bytes | undefined;

  private constructor(id: string, raw: Bytes, key: Key) {
    this.id = id;
    this.#raw = raw;
    this.#key = key;
  }

  static async make(): Promise<Lock> {
    const raw = crypto.getRandomValues(new Uint8Array(32));
    const id = crypto.randomUUID();
    return new Lock(id, raw, await aesKey(raw));
  }

  static async open({ lockId, box }: WrappedLock, by: WrappingKey): Promise<Lock> {
    const raw = await by.unwrap(box, lockId);
    return new Lock(lockId, raw, await aesKey(raw));
  }

  /** Lets another passkey open it too. */
  async wrapFor(by: WrappingKey): Promise<WrappedLock> {
    if (!this.#raw) throw new Error("This lock was let go of.");
    return { lockId: this.id, credentialId: by.credentialId, box: await by.wrap(this.#raw, this.id) };
  }

  async seal(noteId: string, { details, scan }: LockedItem): Promise<SealedItem> {
    const json = JSON.stringify(details);
    const size = encoder.encode(json).byteLength;
    const padded = encoder.encode(
      json + " ".repeat((DETAILS_BLOCK - (size % DETAILS_BLOCK)) % DETAILS_BLOCK),
    );
    return {
      lockId: this.id,
      details: await Box.seal(this.#key, padded, itemContext(this.id, noteId, "details")),
      scan: scan && (await Box.seal(this.#key, packed(scan), itemContext(this.id, noteId, "scan"))),
    };
  }

  async openItem(noteId: string, sealed: SealedItem): Promise<LockedItem> {
    const details = await sealed.details.open(this.#key, itemContext(this.id, noteId, "details"));
    const scan = await sealed.scan?.open(this.#key, itemContext(this.id, noteId, "scan"));
    return {
      details: Details.assert(JSON.parse(decoder.decode(details))),
      scan: scan ? unpacked(scan) : null,
    };
  }

  forget(): void {
    this.#raw?.fill(0);
    this.#raw = undefined;
  }
}

/** A scan's name and type travel inside the box with its bytes: the length of the label, the label, the file. */
function packed({ name, type: mime, bytes }: LockedScan): Bytes {
  const label = encoder.encode(JSON.stringify({ name, type: mime }));
  const all = new Uint8Array(4 + label.byteLength + bytes.byteLength);
  new DataView(all.buffer).setUint32(0, label.byteLength);
  all.set(label, 4);
  all.set(bytes, 4 + label.byteLength);
  return all;
}

function unpacked(all: Bytes): LockedScan {
  const end = 4 + new DataView(all.buffer, all.byteOffset).getUint32(0);
  const label = ScanLabel.assert(JSON.parse(decoder.decode(all.subarray(4, end))));
  return { ...label, bytes: all.slice(end) };
}
