import { join } from "node:path";

import { Buffer } from "../src/bytes.ts";
import { Box, Lock, ulid, WrappingKey } from "@kipi/core";
import type { LockedItem } from "@kipi/core";
import { type } from "arktype";
import { afterAll, beforeAll, describe, expect, it } from "vite-plus/test";

import { MAX_UPLOAD_BYTES } from "@kipi/base";

import { bundleWorker } from "../../../scripts/bundle-worker.ts";
import { Miniflare } from "../../../scripts/miniflare.ts";
import {
  addOptions,
  addPasskey,
  approvalPasskeys,
  assertionOf,
  checkOptions,
  checkPasskey,
  registrationOf,
  removeWithLock,
} from "../src/auth/approval-passkeys.ts";
import { createAuthenticator } from "../src/auth/test-authenticator.ts";
import { digestOf, download, ORIGIN, send, signed } from "./backups.ts";
import { testPostgres } from "./postgres.ts";
import { recordStub } from "./record.ts";

const DAY = 24 * 60 * 60_000;
const SCAN = "%PDF-1.4 SCAN-CANARY-8817 photo page";
const ITEM: LockedItem = {
  details: {
    number: "XK1234567",
    givenNames: "NADIA",
    surname: "KARIM",
    birthDate: "2001-03-14",
    issued: "2021-05-05",
    expires: "2031-05-04",
    nationality: "Utopian",
  },
  scan: { name: "karim-passport.pdf", type: "application/pdf", bytes: new Uint8Array(Buffer.from(SCAN)) },
};
/** The passkeys the fake session says are the person's (harness.ts). */
const PHONE = "phone";
const phoneKey = () => WrappingKey.from(PHONE, new Uint8Array(32).fill(1));
const laptopKey = () => WrappingKey.from("laptop", new Uint8Array(32).fill(2));

const Kept = type({ lockId: "string", details: "string", scan: "boolean" });
const Wraps = type({
  wraps: type({ credentialId: "string", lockId: "string", box: "string" }).array(),
  passkeys: type({ credentialId: "string" }).array(),
});

let mf: Miniflare;
beforeAll(async () => {
  mf = new Miniflare({
    modules: true,
    script: await bundleWorker(join(import.meta.dirname, "harness.ts")),
    compatibilityDate: "2026-07-30",
    compatibilityFlags: ["nodejs_compat"],
    durableObjects: { BASE: { className: "TestBase", useSQLite: true } },
    queueProducers: { JOBS: { queueName: "jobs" } },
    r2Buckets: ["BLOBS"],
    secretsStoreSecrets: { VAULT_KEY: { store_id: "test", secret_name: "vault_key" } },
    bindings: { SIGNING_SECRET: "a-test-secret-that-is-long-enough-to-pass" },
  });
  await (await mf.getSecretsStoreSecretAPI("VAULT_KEY"))().create("x".repeat(43));
});
afterAll(() => mf.dispose());

const record = async (user: string) => (await recordStub(mf))(user);
const stored = async () => {
  const { objects } = await (await mf.getR2Bucket("BLOBS")).list();
  return objects.map(({ key }) => key);
};
function box(text: string): Box {
  const found = Box.of(text);
  if (!found) throw new Error("the server gave back no box");
  return found;
}

/** Seals the passport as the page does, and sends what the page sends. */
async function lockIt(user: string, noteId = ulid(), more: object = {}, typed = ITEM) {
  const lock = await Lock.make();
  const { details, scan, lockId } = await lock.seal(noteId, typed);
  const wrap = await lock.wrapFor(await phoneKey());
  const item = {
    noteId,
    kind: "passport",
    expires: typed.details.expires,
    lockId,
    details: details.text,
    wrap: { ...wrap, box: wrap.box.text },
    ...more,
  };
  const res = await send(mf, user, "/api/lock/items", {
    method: "POST",
    body: scan?.bytes ?? new Uint8Array(),
    headers: { "x-lock-item": JSON.stringify(item) },
  });
  return { noteId, lock, res };
}

async function openIt(user: string, noteId: string, by: WrappingKey) {
  const { wraps } = Wraps.assert(await (await send(mf, user, "/api/lock")).json());
  const wrap = wraps.find(({ credentialId }) => credentialId === by.credentialId);
  if (!wrap) throw new Error(`${by.credentialId} opens nothing here`);
  const lock = await Lock.open({ ...wrap, box: box(wrap.box) }, by);
  const item = Kept.assert(await (await send(mf, user, `/api/lock/items/${noteId}`)).json());
  const scan = new Uint8Array(await (await send(mf, user, `/api/lock/items/${noteId}/scan`)).arrayBuffer());
  return lock.openItem(noteId, {
    lockId: item.lockId,
    details: box(item.details),
    scan: Box.of(scan) ?? null,
  });
}

it("keeps a passport it can't open, and the passkey that locked it opens it again", async () => {
  const { noteId, res } = await lockIt("nadia");
  expect(await res.json()).toEqual({ noteId });
  expect(await openIt("nadia", noteId, await phoneKey())).toEqual(ITEM);
  const notes = await (await send(mf, "nadia", "/api/notes")).text();
  expect(notes).toContain("expires: 2031-05-04");
  expect(await (await send(mf, "nadia", "/api/files")).json(), "it's no upload").toEqual({ files: [] });
  const bucket = await mf.getR2Bucket("BLOBS");
  const all = await Promise.all((await stored()).map(async (key) => (await bucket.get(key))?.text()));
  expect(all).toHaveLength(1);
  expect(all.join()).not.toMatch(/CANARY|karim/);
});

it("takes only boxes, the kind and the expiry: anything typed beside them is refused, unrepeated", async () => {
  for (const more of [
    { number: "XK1234567" },
    { issuer: "UTO" },
    { expires: "XK1234567 " },
    { kind: "XK1234567" },
    { details: "XK1234567" },
    { details: JSON.stringify(ITEM.details) },
  ]) {
    const { res } = await lockIt("strict", ulid(), more);
    expect(res.status).toBe(400);
    expect(await res.text()).not.toContain("XK1234567");
  }
  expect(await (await send(mf, "strict", "/api/notes")).json()).toEqual({ notes: [] });
});

it("lets another of their passkeys open it, and no passkey that isn't theirs", async () => {
  const { noteId, lock } = await lockIt("two-devices");
  const add = async (by: WrappingKey) => {
    const wrap = await lock.wrapFor(by);
    return send(mf, "two-devices", "/api/lock/wraps", {
      method: "POST",
      body: JSON.stringify({ ...wrap, box: wrap.box.text }),
    });
  };
  await expect(openIt("two-devices", noteId, await laptopKey())).rejects.toThrow("opens nothing here");
  expect((await add(await WrappingKey.from("stranger", new Uint8Array(32).fill(3)))).status).toBe(403);
  expect((await add(await laptopKey())).status).toBe(200);
  expect(await openIt("two-devices", noteId, await laptopKey())).toEqual(ITEM);
});

it("gives nothing of a lock to an agent, a laptop, another person or another site", async () => {
  const { noteId, res } = await lockIt("guarded");
  expect(res.status).toBe(200);
  const base = await record("guarded");
  const { id, rev } = await base.addConnection({ kind: "cli" });
  await base.setGrants(id, { level: "write", sensitive: true, holdDays: 0 });
  expect(rev).toBeDefined();
  const bearer = { authorization: `Bearer ${await base.mintToken(id)}` };
  const paths = ["/api/lock", `/api/lock/items/${noteId}`, `/api/lock/items/${noteId}/scan`];
  const theirs = Kept.assert(await (await send(mf, "guarded", paths[1] ?? "")).json());
  for (const path of paths) {
    const asked = await mf.dispatchFetch(`https://kipi.test${path}`, { headers: bearer });
    expect(asked.status, path).toBe(401);
  }
  const files = await (await mf.dispatchFetch("https://kipi.test/cli/files", { headers: bearer })).text();
  expect(files).not.toContain("lock-");
  const caller = { actor: "laptop", connectionId: id };
  for (const refused of [
    await base.lock(caller),
    await base.lockedItem(noteId, caller),
    await base.lockedScan(noteId, caller),
    await base.addLockWrap({ credentialId: PHONE, lockId: theirs.lockId, box: "a".repeat(80) }, caller),
  ])
    expect(refused).toMatchObject({ status: "forbidden" });
  const told = JSON.stringify(await base.tool({ connectionId: id }, "get", { ids: [noteId] }));
  expect(told).toContain("Only they can open it");
  expect(told).not.toContain(theirs.details);
  expect((await send(mf, "someone-else", `/api/lock/items/${noteId}`)).status).toBe(404);
  const elsewhere = await mf.dispatchFetch("https://kipi.test/api/lock/wraps", {
    method: "POST",
    headers: { cookie: "user=guarded", origin: "https://evil.example" },
    body: "{}",
  });
  expect(elsewhere.status).toBe(403);
});

it("a passport that can't be kept leaves no scan behind, and takes no other note's place", async () => {
  const { noteId, lock } = await lockIt("tidy");
  const base = await record("tidy");
  await base.mutate({ op: "delete", noteId, baseRev: 1 }, { actor: "human" });
  const before = await stored();
  const again = await lockIt("tidy-other", noteId);
  expect(again.res.status, "another record may use the same id").toBe(200);
  const kept = await stored();
  const same = await lockIt("tidy", noteId, { lockId: lock.id, wrap: null });
  expect(same.res.status).toBeGreaterThanOrEqual(400);
  expect(same.res.status).toBeLessThan(500);
  expect(await stored()).toEqual(kept);
  expect(kept).toHaveLength(before.length + 1);
});

it("a purged note's scan leaves storage, and deleting the account leaves no box anywhere", async () => {
  const before = await stored();
  const { noteId } = await lockIt("leaving");
  const second = await lockIt("staying");
  const added = (await stored()).filter((key) => !before.includes(key));
  expect(added).toHaveLength(2);
  const base = await record("leaving");
  const gone = await base.mutate({ op: "delete", noteId, baseRev: 1 }, { actor: "human" });
  expect(gone.status).toBe("applied");
  await base.dispatch();
  expect(await stored(), "it can still be restored").toEqual(expect.arrayContaining(added));
  await base.age(31 * DAY);
  await base.dispatch();
  expect((await stored()).filter((key) => added.includes(key))).toHaveLength(1);

  const other = await record("staying");
  await other.erase();
  expect((await stored()).filter((key) => added.includes(key))).toEqual([]);
  expect(await (await send(mf, "staying", "/api/lock")).json()).toMatchObject({ wraps: [] });
  expect((await send(mf, "staying", `/api/lock/items/${second.noteId}`)).status).toBe(404);
});

const Index = type({
  lock: {
    wraps: "unknown[]",
    items: type({ noteId: "string", scan: { digest: "string", in: "string" } }).array(),
  },
});

it("a backup carries what's locked still locked, and restored elsewhere the same passkey opens it", async () => {
  const { noteId } = await lockIt("backup-lock-from");
  const zip = await download(mf, "backup-lock-from");
  const everything = zip.names.map((name) => zip.read(name).toString("latin1")).join("\n");
  expect(everything).not.toMatch(/XK1234567|NADIA|CANARY|karim/);
  expect(zip.read("README.txt").toString()).toContain("1 passport or ID, still locked");
  const { lock } = Index.assert(JSON.parse(zip.index.toString()));
  const scan = lock.items[0]?.scan;
  if (!scan) throw new Error("the backup has no scan");

  const to = "backup-lock-to";
  const about = { digest: digestOf(zip.index), seal: zip.seal };
  expect(await (await signed(mf, to, "/api/restore", about)).json()).toEqual({ sent: [] });
  const finish = () =>
    send(mf, to, "/api/restore/finish", { method: "POST", body: new Uint8Array(zip.index) });
  expect(await (await finish()).text()).toMatch(/didn't arrive/);
  const sent = await send(mf, to, `/api/restore/locked/${scan.digest}`, {
    method: "POST",
    body: new Uint8Array(zip.read(scan.in)),
  });
  expect(await sent.json()).toEqual({ sent: true });
  expect(await (await finish()).json()).toMatchObject({ locked: 1 });
  await (await record(to)).dispatch();
  expect(await openIt(to, noteId, await phoneKey())).toEqual(ITEM);
  await expect(openIt(to, noteId, await WrappingKey.from(PHONE, new Uint8Array(32).fill(9)))).rejects.toThrow(
    "operation",
  );
});

it("a scan of the largest size a file can be is locked, backed up and restored", async () => {
  const bytes = new Uint8Array(MAX_UPLOAD_BYTES).fill(7);
  const largest = { ...ITEM, scan: { name: "karim-passport.pdf", type: "application/pdf", bytes } };
  const { noteId, res } = await lockIt("largest-from", ulid(), {}, largest);
  expect(res.status).toBe(200);
  const zip = await download(mf, "largest-from");
  const scan = Index.assert(JSON.parse(zip.index.toString())).lock.items[0]?.scan;
  if (!scan) throw new Error("the backup has no scan");
  const sealed = new Uint8Array(zip.read(scan.in));
  expect(sealed.byteLength).toBeGreaterThan(MAX_UPLOAD_BYTES);

  const to = "largest-to";
  await signed(mf, to, "/api/restore", { digest: digestOf(zip.index), seal: zip.seal });
  const put = (path: string, body: Uint8Array) => send(mf, to, path, { method: "POST", body });
  const sent = await put(`/api/restore/locked/${scan.digest}`, sealed);
  expect(await sent.json()).toEqual({ sent: true });
  const plain = await put(`/api/restore/files/${scan.digest}`, sealed);
  expect(plain.status, "any other file is held to its own limit").toBe(413);
  expect(await (await put("/api/restore/finish", new Uint8Array(zip.index))).json()).toMatchObject({
    locked: 1,
  });
  const opened = await openIt(to, noteId, await phoneKey());
  expect(digestOf(opened.scan?.bytes ?? new Uint8Array())).toBe(digestOf(bytes));
});

describe("removing a passkey that opens the lock", () => {
  const db = testPostgres();
  const NOW = Date.UTC(2026, 11, 27, 12);
  const LOCK = "0b7a1d5e-0000-4000-8000-000000000001";
  const wrapOf = (credentialId: string) => ({ credentialId, lockId: LOCK, box: "a".repeat(80) });

  /** Someone with a passport their phone and laptop open, and a key that only signs them in. */
  async function person(userId: string) {
    const asker = { userId, sessionId: `sess_${userId}` };
    const add = async () => {
      const device = createAuthenticator(ORIGIN);
      const session = { userId, sessionId: `sess_${device.id}` };
      const made = registrationOf(device.register(await addOptions(db, session, undefined, ORIGIN, NOW)));
      if (!made) throw new Error("the route would refuse this registration's shape");
      expect(await addPasskey(db, session, made, ORIGIN, NOW)).toEqual({ added: true });
      return device;
    };
    const [phone, laptop, key] = [await add(), await add(), await add()];
    const base = await record(userId);
    const human = { actor: "human" };
    const item = {
      noteId: ulid(),
      kind: "passport",
      expires: null,
      lockId: LOCK,
      details: "a".repeat(80),
    } as const;
    expect(await base.keepLocked({ ...item, wrap: wrapOf(phone.id) }, null, human)).toHaveProperty("noteId");
    const letIn = (id: string) => base.addLockWrap(wrapOf(id), human);
    expect(await letIn(laptop.id)).toEqual({ added: true });
    return {
      phone: phone.id,
      laptop: laptop.id,
      key: key.id,
      letIn,
      /** A check just now, with the key. */
      check: async () => {
        const options = await checkOptions(db, asker, ORIGIN, NOW);
        const answer = options && assertionOf(key.authenticate(options));
        if (!answer) throw new Error("no passkey to sign with");
        expect(await checkPasskey(db, asker, answer, ORIGIN, NOW)).toEqual({ checked: true });
      },
      remove: (credentialId: string, { warned = false, now = NOW, using = db } = {}) =>
        removeWithLock(using, base, asker, { credentialId, warned }, now),
      openers: async () => {
        const lock = await base.lock(human);
        return "wraps" in lock ? lock.wraps.map((wrap) => wrap.credentialId) : [];
      },
      listed: async () => (await approvalPasskeys(db, userId)).map((passkey) => passkey.credentialId),
    };
  }

  it("takes its copy of the key with it, and neither goes without a check just now", async () => {
    const { phone, laptop, key, check, remove, openers, listed } = await person("removes-one");
    expect(await remove(laptop)).toBe("needsPasskey");
    await check();
    expect(await remove(laptop, { now: NOW + 2 * 60_000 })).toBe("needsPasskey");
    expect(await openers()).toHaveLength(2);
    expect(await remove(laptop)).toBe("removed");
    expect(await openers()).toEqual([phone]);
    expect(await listed()).toEqual([phone, key]);
  });

  it("says so before the last one goes, and takes it once they have been told", async () => {
    const { phone, laptop, check, remove, openers, listed } = await person("removes-last");
    await check();
    expect(await remove(laptop)).toBe("removed");
    expect(await remove(phone)).toBe("losesLock");
    expect(await openers()).toEqual([phone]);
    expect(await listed()).toContain(phone);
    expect(await remove(phone, { warned: true })).toBe("removed");
    expect(await openers()).toEqual([]);
  });

  it("never lets two removals at once take both that open it without a word", async () => {
    const { phone, laptop, check, remove, openers, listed } = await person("removes-two");
    await check();
    const said = await Promise.all([remove(phone), remove(laptop)]);
    expect(said.toSorted()).toEqual(["losesLock", "removed"]);
    const [left, ...more] = await openers();
    expect(more).toEqual([]);
    expect(await listed()).toContain(left);
  });

  it("cut short, leaves no copy without its passkey, which can be removed again or let back in", async () => {
    const { phone, laptop, check, remove, letIn, openers, listed } = await person("cut-short");
    await check();
    const dying: typeof db = Object.create(db);
    dying.query = async (text: string, values?: Array<unknown>) => {
      if (text.includes(`delete from "approval_passkeys"`)) throw new Error("cut short");
      return db.query(text, values);
    };
    await expect(remove(phone, { using: dying })).rejects.toThrow("cut short");
    expect(await openers()).toEqual([laptop]);
    expect(await listed()).toContain(phone);
    expect(await letIn(phone)).toEqual({ added: true });
    await expect(remove(phone, { using: dying })).rejects.toThrow("cut short");
    expect(await remove(phone)).toBe("removed");
    expect(await listed()).not.toContain(phone);
  });

  it("drops a copy whose passkey isn't listed, such as a restored one's, only after a check too", async () => {
    const { phone, laptop, check, remove, letIn, openers } = await person("removes-restored");
    await letIn("restored");
    expect(await remove("restored", { warned: true })).toBe("needsPasskey");
    expect(await openers()).toHaveLength(3);
    await check();
    expect(await remove("restored")).toBe("missing");
    expect((await openers()).toSorted()).toEqual([phone, laptop].toSorted());
  });
});
