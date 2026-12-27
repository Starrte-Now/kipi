// What the record keeps of Kipi's lock (packages/core/src/lock.ts): boxes it can't open, and for each passkey a copy of
// the key it can't read either. Only the person's own session reaches them, never an agent, a laptop or a job. In the
// clear there is a note that says what kind of document it is and when it expires.
import { isDay } from "@kipi/core";
import type { LockedKind } from "@kipi/core";

import { isCompany } from "./connections.ts";
import type { Context, Forbidden } from "./mutate.ts";
import { getNote } from "./notes.ts";
import type { Sql } from "./sql.ts";
import { keepTyped } from "./typed-notes.ts";

/** The lock's key as one passkey opens it. Every row names the same lock: a record has one. */
export interface LockWrap {
  readonly credentialId: string;
  readonly lockId: string;
  readonly box: string;
}

interface LockItem {
  readonly noteId: string;
  readonly lockId: string;
  readonly details: string;
  /** Its scan's box in R2, by the name `purgeFiles` and a restore know blobs by. */
  readonly scan: string | null;
  readonly scanKey: string | null;
  readonly bytes: number;
}

/** What a scan's box is called where files go by their id: a name none of them has, made of the box's own SHA-256. */
export const scanName = (digest: string) => `lock-${digest}`;
export const digestIn = (name: string) => name.slice("lock-".length);

const ONLY_YOU: Forbidden = { status: "forbidden", reason: "Only you can reach what you locked." };

/** Why this caller has no lock here: it isn't the person, or the record is a company's. */
export function refuseLock(sql: Sql, ctx: Context): Forbidden | undefined {
  if (ctx.connection !== undefined || ctx.actor !== "human") return ONLY_YOU;
  return isCompany(sql) ? { status: "forbidden", reason: "A company's record has no lock." } : undefined;
}

export const lockWraps = (sql: Sql): Array<LockWrap> =>
  sql.all("SELECT credentialId, lockId, box FROM lock_wraps ORDER BY credentialId");

const lockId = (sql: Sql) => sql.all<{ lockId: string }>("SELECT lockId FROM lock_wraps LIMIT 1")[0]?.lockId;

const ITEMS = "SELECT noteId, lockId, details, scan, scanKey, bytes FROM lock_items";

export const lockedItems = (sql: Sql): Array<LockItem> => sql.all(`${ITEMS} ORDER BY noteId`);

/** A locked item whose note is still there. One in Recently deleted opens again once it's restored. */
export const lockedItem = (sql: Sql, noteId: string): LockItem | undefined =>
  getNote(sql, noteId)?.deletedAt === null
    ? sql.all<LockItem>(`${ITEMS} WHERE noteId = ?`, noteId)[0]
    : undefined;

const TITLES: Readonly<Record<LockedKind, string>> = {
  passport: "Passport",
  "national-id": "National ID",
};

export interface NewLocked {
  /** Made in the page, which seals it into the boxes, so one sent twice is kept once. */
  readonly noteId: string;
  readonly kind: LockedKind;
  readonly expires: string | null;
  readonly lockId: string;
  readonly details: string;
  readonly scan: { readonly name: string; readonly key: string; readonly bytes: number } | null;
  /** The new lock's first copy of its key, when no passkey opens one yet. */
  readonly wrap: LockWrap | null;
}

/** Keeps one locked item and its note, both or neither. */
export function keepLocked(
  sql: Sql,
  item: NewLocked,
  ctx: Context,
): { readonly noteId: string } | Forbidden | { readonly error: string } {
  const refused = refuseLock(sql, ctx);
  if (refused) return refused;
  const { noteId, kind, expires, scan, wrap } = item;
  return sql.transaction(() => {
    if (lockedItem(sql, noteId)) return { noteId };
    if (getNote(sql, noteId)) return { error: "Reload Kipi, then add this again." };
    if (expires !== null && !(expires.length === 10 && isDay(expires)))
      return { error: "Give the day it expires." };
    const current = lockId(sql);
    // Two devices that each made a first lock at once: the second starts again, with the lock the first one made.
    if (current === undefined ? wrap?.lockId !== item.lockId : current !== item.lockId)
      return { error: "Your lock changed on another device. Try again." };
    const kept = keepTyped(
      sql,
      {
        id: noteId,
        type: "LockedDocument",
        fields: { title: TITLES[kind], kind, kept: "kipi-lock", ...(expires !== null && { expires }) },
        text: "It's locked with the person's passkey. Only they can open it, on this note's page in Kipi. Kipi can't, and no agent can.",
      },
      ctx,
    );
    if (!("noteId" in kept)) return kept;
    if (wrap && current === undefined) insertWrap(sql, wrap);
    insertItem(sql, {
      noteId,
      lockId: item.lockId,
      details: item.details,
      scan: scan?.name ?? null,
      scanKey: scan?.key ?? null,
      bytes: scan?.bytes ?? 0,
    });
    return kept;
  });
}

const insertWrap = (sql: Sql, { credentialId, lockId: id, box }: LockWrap) =>
  sql.all(
    "INSERT INTO lock_wraps (credentialId, lockId, box) VALUES (?, ?, ?) ON CONFLICT (credentialId) DO NOTHING",
    credentialId,
    id,
    box,
  );

const insertItem = (sql: Sql, { noteId, lockId: id, details, scan, scanKey, bytes }: LockItem) =>
  sql.all(
    "INSERT INTO lock_items (noteId, lockId, details, scan, scanKey, bytes) VALUES (?, ?, ?, ?, ?, ?)",
    noteId,
    id,
    details,
    scan,
    scanKey,
    bytes,
  );

/** Lets another passkey open the lock. Its page opened the lock first, or it would have no key to wrap. */
export function addWrap(
  sql: Sql,
  wrap: LockWrap,
  ctx: Context,
): { readonly added: true } | Forbidden | { readonly error: string } {
  const refused = refuseLock(sql, ctx);
  if (refused) return refused;
  if (lockId(sql) !== wrap.lockId) return { error: "Your lock changed on another device. Try again." };
  insertWrap(sql, wrap);
  return { added: true };
}

/** Whether taking this passkey away leaves something locked that nobody could open. */
const opensAlone = (sql: Sql, credentialId: string): boolean =>
  sql.all(
    `SELECT 1 FROM lock_wraps mine WHERE credentialId = ?
       AND NOT EXISTS (SELECT 1 FROM lock_wraps other WHERE other.credentialId != mine.credentialId)
       AND EXISTS (SELECT 1 FROM lock_items WHERE lock_items.lockId = mine.lockId)`,
    credentialId,
  ).length > 0;

/**
 * Takes a passkey's copy of the key away. The last one that opens something stays until the person has been `warned`.
 * One step, so of two removed at once the second sees that the first is gone.
 */
export const dropWrap = (sql: Sql, credentialId: string, warned: boolean): "dropped" | "losesLock" =>
  sql.transaction(() => {
    if (!warned && opensAlone(sql, credentialId)) return "losesLock";
    sql.all("DELETE FROM lock_wraps WHERE credentialId = ?", credentialId);
    return "dropped";
  });

/** Puts back a backup's lock as it was. The record holds nothing yet, so a lock left from before opens nothing. */
export function installLock(sql: Sql, wraps: ReadonlyArray<LockWrap>, items: ReadonlyArray<LockItem>): void {
  sql.all("DELETE FROM lock_wraps");
  for (const wrap of wraps) insertWrap(sql, wrap);
  for (const item of items) insertItem(sql, item);
}

/** Drops the boxes of every note that is gone for good, and queues their scans to leave R2. */
export function purgeLocked(sql: Sql, now: number): void {
  sql.all(
    `INSERT INTO blobs_gone (r2Key, sha256, at)
       SELECT scanKey, scan, ? FROM lock_items WHERE scan IS NOT NULL AND noteId NOT IN (SELECT id FROM notes)
     ON CONFLICT (r2Key) DO UPDATE SET at = excluded.at`,
    now,
  );
  sql.all("DELETE FROM lock_items WHERE noteId NOT IN (SELECT id FROM notes)");
}

export const isLockedScan = (sql: Sql, name: string): boolean =>
  sql.all("SELECT 1 FROM lock_items WHERE scan = ?", name).length > 0;
