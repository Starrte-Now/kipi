import { deepStrictEqual as same, equal, match, ok } from "node:assert/strict";

import { parseNote } from "@kipi/core";

import {
  addWrap,
  blobsDue,
  callTool,
  dropWrap,
  dueJobs,
  getNote,
  installBackup,
  keepLocked,
  listNotes,
  lockedItem,
  lockWraps,
  migrate,
  mutate,
  planOf,
  purge,
  readBackup,
  reminderWork,
  startCompany,
  takeBackup,
  TOMBSTONE_MS,
  TOOLS,
} from "../src/index.ts";
import type { NewLocked, Sql } from "../src/index.ts";
import type { Case } from "./cases.ts";
import { as, connection, indexed, record } from "./tool-cases.ts";

const T0 = Date.UTC(2026, 11, 27);
const DAY = 24 * 60 * 60_000;
const human = { actor: "human", now: T0 };
const ID = "01M8PASSPQRT0000000000000A";
const LOCK = "0b7a1d5e-0000-4000-8000-000000000001";
const DIGEST = "a".repeat(64);
/** What only the person's page may hand out: every box begins like this, so one is seen wherever it turns up. */
const BOX = "SEALEDBOX";
const phone = { credentialId: "phone", lockId: LOCK, box: `${BOX}-wrap-phone` };
const laptop = { credentialId: "laptop", lockId: LOCK, box: `${BOX}-wrap-laptop` };
const PASSPORT: NewLocked = {
  noteId: ID,
  kind: "passport",
  expires: "2031-05-04",
  lockId: LOCK,
  details: `${BOX}-details`,
  scan: { name: `lock-${DIGEST}`, key: `blobs/old/lock-${DIGEST}`, bytes: 1000 },
  wrap: phone,
};
const NID: NewLocked = {
  ...PASSPORT,
  noteId: "01M8PASSPQRT0000000000000B",
  kind: "national-id",
  expires: null,
  scan: null,
  wrap: null,
};

const locked = (sql: Sql, item: NewLocked = PASSPORT) => {
  const kept = keepLocked(sql, item, human);
  same(kept, { noteId: item.noteId });
};
const remove = (sql: Sql, noteId: string, now = T0) => {
  const note = getNote(sql, noteId);
  ok(note);
  equal(mutate(sql, { op: "delete", noteId, baseRev: note.rev }, { ...human, now }).status, "applied");
};

export const lockCases: Record<string, Case> = {
  "a locked passport's note is private in a record that hasn't learned the type": (sql) => {
    migrate(sql);
    locked(sql);
    const note = getNote(sql, ID);
    same([note?.path, note?.class], ["identity/passport.md", "sensitive"]);
  },
  "in the clear a locked passport has its kind and expiry, and nothing else": (sql, fixtures) => {
    record(sql, fixtures);
    locked(sql);
    locked(sql);
    const note = getNote(sql, ID);
    ok(note);
    equal(note.class, "sensitive");
    match(note.path, /^identity\/passport/);
    same(parseNote(note.raw).data, {
      id: ID,
      type: "LockedDocument",
      title: "Passport",
      kind: "passport",
      kept: "kipi-lock",
      expires: "2031-05-04",
    });
    locked(sql, NID);
    ok(!Object.hasOwn(parseNote(getNote(sql, NID.noteId)?.raw ?? "").data, "expires"));
    equal(planOf(sql, T0).bytes, 1000);
    same(blobsDue(sql, Infinity), []);
  },

  "a record that has learned no types keeps a locked passport too, and its expiry is reminded of": (
    sql,
    fixtures,
  ) => {
    record(sql, fixtures);
    sql.all("DELETE FROM schema");
    locked(sql, { ...PASSPORT, expires: "2027-01-10" });
    equal(getNote(sql, ID)?.class, "sensitive");
    ok(dueJobs(sql, T0).some(({ kind }) => kind === "remind"));
    equal(reminderWork(sql, T0).private, 1);
  },

  "a company has no lock, its owner's included": (sql) => {
    migrate(sql);
    startCompany(sql, "Northvale Robotics", T0);
    for (const actor of ["human", "member:owner"])
      ok("status" in keepLocked(sql, PASSPORT, { actor, now: T0 }));
    same(sql.all("SELECT 1 FROM lock_items"), []);
  },

  "nobody but the person keeps something locked, or adds a way to open it": (sql, fixtures) => {
    record(sql, fixtures);
    const agent = as(connection(sql, { level: "write", sensitive: true }), T0);
    const before = listNotes(sql).length;
    ok("status" in keepLocked(sql, PASSPORT, agent));
    locked(sql);
    ok("status" in addWrap(sql, laptop, agent));
    same(lockWraps(sql), [phone]);
    equal(listNotes(sql).length, before + 1);
  },

  "a record has one lock: another one's boxes are refused, and nothing of them is kept": (sql, fixtures) => {
    record(sql, fixtures);
    const other = "0b7a1d5e-0000-4000-8000-000000000002";
    ok("error" in keepLocked(sql, { ...PASSPORT, wrap: null }, human), "a first item needs a way to open it");
    ok("error" in keepLocked(sql, { ...PASSPORT, wrap: { ...phone, lockId: other } }, human));
    locked(sql);
    const second = { ...NID, lockId: other, wrap: { ...laptop, lockId: other } };
    ok("error" in keepLocked(sql, second, human));
    ok("error" in addWrap(sql, { ...laptop, lockId: other }, human));
    equal(getNote(sql, NID.noteId), undefined);
    same(lockWraps(sql), [phone]);
    same(keepLocked(sql, { ...PASSPORT, details: `${BOX}-other` }, human), { noteId: ID });
    equal(lockedItem(sql, ID)?.details, PASSPORT.details, "one sent again never writes over the first");
    // Nor does a copy sent again under a passkey's name take the place of the one that opens it.
    ok("added" in addWrap(sql, { ...phone, box: `${BOX}-other` }, human));
    same(lockWraps(sql), [phone]);
  },

  "no tool shows an agent a box or a wrapped key, and it reads that only the person opens it": (
    sql,
    fixtures,
  ) => {
    record(sql, fixtures);
    locked(sql);
    indexed(sql);
    const agent = as(connection(sql, { level: "write", sensitive: true }), T0);
    const args: Partial<Record<string, ReadonlyArray<object>>> = {
      get: [
        { ids: [ID], history: true },
        { ids: [ID], pages: { from: 1, to: 5 } },
      ],
      search: [{ text: "passport" }, { text: BOX }],
      query: [{ type: "LockedDocument" }, {}],
      related: [{ id: ID }],
      photos: [{ id: ID }],
      ask: [{ question: "What is my passport number?" }],
    };
    const said = Object.keys(TOOLS).flatMap((name) =>
      (args[name] ?? [{}]).map((input) => JSON.stringify(callTool(sql, name, input, agent))),
    );
    for (const text of said) ok(!text.includes(BOX) && !text.includes(DIGEST) && !text.includes(LOCK), text);
    const got = JSON.stringify(callTool(sql, "get", { ids: [ID] }, agent));
    match(got, /locked with the person's passkey/);
    match(got, /Only they can open it/);
    // What the search for a box would look like if one were ever in a note.
    ok(JSON.stringify(lockedItem(sql, ID)).includes(BOX));
  },

  "a removed passkey's copy goes, and the last one that opens something is known before it does": (
    sql,
    fixtures,
  ) => {
    record(sql, fixtures);
    locked(sql);
    equal(dropWrap(sql, "phone", false), "losesLock");
    equal(dropWrap(sql, "laptop", false), "dropped", "it opens nothing");
    same(lockWraps(sql), [phone]);
    ok("added" in addWrap(sql, laptop, human));
    equal(dropWrap(sql, "phone", false), "dropped");
    same(lockWraps(sql), [laptop]);
    equal(dropWrap(sql, "laptop", false), "losesLock");
    same(lockWraps(sql), [laptop]);
    equal(dropWrap(sql, "laptop", true), "dropped");
    same(lockWraps(sql), []);
    // Nothing opens the first one any more, so the next thing locked starts a new lock and leaves it be.
    const next = "0b7a1d5e-0000-4000-8000-000000000003";
    locked(sql, { ...NID, lockId: next, wrap: { ...phone, lockId: next } });
    equal(lockedItem(sql, ID)?.lockId, LOCK);
    same(
      lockWraps(sql).map((wrap) => wrap.lockId),
      [next],
    );
  },

  "deleting it takes its boxes when the note goes for good, and not while it can be restored": (
    sql,
    fixtures,
  ) => {
    record(sql, fixtures);
    locked(sql);
    locked(sql, NID);
    remove(sql, ID);
    equal(lockedItem(sql, ID), undefined, "it opens for nobody while it's deleted");
    purge(sql, T0 + TOMBSTONE_MS - 1);
    equal(sql.all("SELECT 1 FROM lock_items").length, 2);
    same(blobsDue(sql, Infinity), []);
    purge(sql, T0 + TOMBSTONE_MS);
    same(sql.all("SELECT noteId FROM lock_items"), [{ noteId: NID.noteId }]);
    same(blobsDue(sql, T0 + TOMBSTONE_MS), [{ r2Key: `blobs/old/lock-${DIGEST}`, sha256: `lock-${DIGEST}` }]);
  },

  "a backup carries boxes and wrapped copies as they are, and a restore puts them back": (sql, fixtures) => {
    record(sql, fixtures);
    locked(sql);
    locked(sql, NID);
    ok("added" in addWrap(sql, laptop, human));
    const draft = takeBackup(sql, T0 + DAY, new Set());
    same(draft.lock, {
      wraps: [laptop, phone],
      items: [
        {
          noteId: ID,
          lockId: LOCK,
          details: PASSPORT.details,
          scan: { digest: DIGEST, bytes: 1000, in: `locked/${ID}.box` },
        },
        { noteId: NID.noteId, lockId: LOCK, details: NID.details, scan: null },
      ],
    });
    const without = takeBackup(sql, T0 + DAY, new Set([`lock-${DIGEST}`]));
    equal(without.lock?.items[0]?.scan, null);
    same(without.left.missing, [`locked/${ID}.box`]);

    const backup = readBackup(JSON.stringify({ ...draft, files: [] }));
    ok(!("error" in backup));
    const stray = { ...draft, files: [], notes: draft.notes.filter(({ id }) => id !== ID) };
    ok("error" in readBackup(JSON.stringify(stray)), "a box with no note");
    for (const table of ["notes", "revisions", "proposals", "schema", "lock_items", "lock_wraps"])
      sql.all(`DELETE FROM ${table}`);
    // Left from before in a record that holds nothing now.
    sql.all("INSERT INTO lock_wraps (credentialId, lockId, box) VALUES ('old', 'old', 'old')");
    const options = { genuine: false, now: T0 + 2 * DAY };
    ok("error" in installBackup(sql, backup, { ...options, sent: new Map() }), "its scan didn't arrive");
    const r2Key = `blobs/new/lock-${DIGEST}`;
    const here = { sha256: `lock-${DIGEST}`, r2Key, digest: DIGEST, bytes: 1000 };
    const restored = installBackup(sql, backup, { ...options, sent: new Map([[DIGEST, here]]) });
    ok("locked" in restored, JSON.stringify(restored));
    equal(restored.locked, 2);
    same(lockWraps(sql), [laptop, phone]);
    same(lockedItem(sql, ID), {
      noteId: ID,
      lockId: LOCK,
      details: PASSPORT.details,
      scan: `lock-${DIGEST}`,
      scanKey: r2Key,
      bytes: 1000,
    });
  },
};
