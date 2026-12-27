import { describe, expect, it } from "vite-plus/test";

import { Box, Lock, LOCK_SALT, WrappingKey } from "./lock.ts";
import type { LockedItem } from "./lock.ts";

const NOTE = "01M8PASSPORT0000000000000A";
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
  scan: {
    name: "passport.pdf",
    type: "application/pdf",
    bytes: new TextEncoder().encode("%PDF-1.4 SCAN-CANARY-8817"),
  },
};
/** How WebCrypto says a box wasn't sealed with this key for this place. */
const REFUSED = { name: "OperationError" };
/** Each passkey answers the lock's salt with 32 bytes of its own. */
const secret = (fill: number) => new Uint8Array(32).fill(fill);
const passkey = (id: string, fill: number) => WrappingKey.from(id, secret(fill));
const kept = (box: Box) => Box.of(box.text) ?? expect.unreachable();

describe("Kipi's lock", () => {
  it("gives back what was typed and the scan, through any passkey it was wrapped for", async () => {
    const [phone, laptop] = await Promise.all([passkey("phone", 1), passkey("laptop", 2)]);
    const lock = await Lock.make();
    const sealed = await lock.seal(NOTE, ITEM);
    const byPhone = await lock.wrapFor(phone);
    const reopened = await Lock.open({ ...byPhone, box: kept(byPhone.box) }, phone);
    expect(await reopened.openItem(NOTE, { ...sealed, details: kept(sealed.details) })).toEqual(ITEM);
    const byLaptop = await reopened.wrapFor(laptop);
    expect(await (await Lock.open(byLaptop, laptop)).openItem(NOTE, sealed)).toEqual(ITEM);
    const typed = await lock.seal(NOTE, { ...ITEM, scan: null });
    expect((await lock.openItem(NOTE, typed)).scan).toBeNull();
  });

  it("opens for no other passkey, and one passkey's copy isn't another's", async () => {
    const [phone, thief] = await Promise.all([passkey("phone", 1), passkey("thief", 9)]);
    const wrapped = await (await Lock.make()).wrapFor(phone);
    await expect(Lock.open(wrapped, thief)).rejects.toMatchObject(REFUSED);
    // The same secret under another passkey's name: the name is sealed in.
    await expect(Lock.open(wrapped, await passkey("other", 1))).rejects.toMatchObject(REFUSED);
  });

  it("keeps a box to its own lock, note and part", async () => {
    const lock = await Lock.make();
    const { details, scan } = await lock.seal(NOTE, ITEM);
    const elsewhere = await (await Lock.make()).seal(NOTE, ITEM);
    const parts = { lockId: lock.id, details, scan };
    await expect(lock.openItem("01M8PASSPORT0000000000000B", parts)).rejects.toMatchObject(REFUSED);
    await expect(lock.openItem(NOTE, { ...parts, details: scan ?? details })).rejects.toMatchObject(REFUSED);
    await expect(lock.openItem(NOTE, { ...parts, scan: details })).rejects.toMatchObject(REFUSED);
    await expect(lock.openItem(NOTE, elsewhere)).rejects.toMatchObject(REFUSED);
    const bent = details.bytes.slice();
    bent[20] = (bent[20] ?? 0) ^ 1;
    await expect(lock.openItem(NOTE, { ...parts, details: Box.of(bent) ?? details })).rejects.toMatchObject(
      REFUSED,
    );
  });

  it("shows nothing of what it holds: not in a box, not in its length, and not when printed", async () => {
    const lock = await Lock.make();
    const long = { ...ITEM.details, givenNames: "NADIA ".repeat(20) };
    const [short, longer] = await Promise.all([
      lock.seal(NOTE, ITEM),
      lock.seal(NOTE, { details: long, scan: null }),
    ]);
    expect(short.details.bytes.byteLength).toBe(longer.details.bytes.byteLength);
    const all = Buffer.concat([short.details.bytes, short.scan?.bytes ?? new Uint8Array()]).toString(
      "latin1",
    );
    for (const word of ["XK1234567", "NADIA", "passport.pdf", "SCAN-CANARY"]) expect(all).not.toContain(word);
    expect(JSON.stringify([lock, await passkey("phone", 1), short.details])).toBe(
      JSON.stringify([{ id: lock.id }, { credentialId: "phone" }, {}]),
    );
  });

  it("wipes the passkey's secret once used, and gives no copy after it is let go of", async () => {
    const answered = secret(7);
    const phone = await WrappingKey.from("phone", answered);
    expect(answered).toEqual(new Uint8Array(32));
    const lock = await Lock.make();
    lock.forget();
    await expect(lock.wrapFor(phone)).rejects.toThrow("let go");
  });

  it("asks every passkey the same thing for good: another salt would open nothing already locked", () => {
    expect(new TextDecoder().decode(LOCK_SALT)).toBe("kipi lock v1");
  });

  it("takes nothing that can't be a box", () => {
    for (const wrong of ["", "short", "not base64url!", "a".repeat(37), new Uint8Array(27)])
      expect(Box.of(wrong)).toBeUndefined();
  });
});
