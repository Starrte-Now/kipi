import { readFileSync } from "node:fs";
import { join } from "node:path";

import type { CDPSession, Page } from "playwright";

import type { Scenario } from "./scenario.ts";
import { addDevice, useRealPasskeys } from "./virtual-passkey.ts";
import { traces, watchWire } from "./wire.ts";

const SCAN = readFileSync(join(import.meta.dirname, "../../fixtures/scans/passport-scan.pdf"));
const FILE = "karim-passport-8817.pdf";
const PDF = { name: FILE, mimeType: "application/pdf", buffer: SCAN };
const EXPIRES = "2031-05-04";
/** What is typed. Kipi may know when it expires, and nothing else. */
const TYPED = {
  "Passport number": "XK1234567",
  "Given names": "NADIA MEHREEN",
  Surname: "KARIM-OKONJO",
  Nationality: "UTOPIAN-8817",
  "Birth date": "2001-03-14",
  Issued: "2021-05-05",
};

/** Keeps each raw key the page takes in, before it's wiped: the lock's own, and what the passkey answered. */
const KEEP_KEYS = `{
  const kept = [];
  const real = SubtleCrypto.prototype.importKey;
  SubtleCrypto.prototype.importKey = function (format, raw, ...rest) {
    if (format === "raw") kept.push(Array.from(new Uint8Array(raw)));
    return real.call(this, format, raw, ...rest);
  };
  const get = CredentialsContainer.prototype.get;
  globalThis.seen = { kept, checks: 0 };
  CredentialsContainer.prototype.get = function (...args) {
    globalThis.seen.checks++;
    return get.apply(this, args);
  };
}`;
const keysIn = async (page: Page) =>
  (await page.evaluate<Array<Array<number>>>("globalThis.seen.kept")).map((key) => new Uint8Array(key));
const checksIn = (page: Page) => page.evaluate<number>("globalThis.seen.checks");

/** Everything that may never leave the page, or stay on the device. The scan is looked for by pieces all through it. */
const secrets = (keys: ReadonlyArray<Uint8Array>): Record<string, string | Uint8Array> => ({
  ...TYPED,
  "the file's name": FILE,
  ...Object.fromEntries(
    [0, 0.2, 0.4, 0.6, 0.8].map((part) => {
      const at = Math.floor(SCAN.length * part);
      return [`the file's bytes at ${at}`, SCAN.subarray(at, at + 24)];
    }),
  ),
  ...Object.fromEntries(keys.map((key, i) => [`raw key ${i}`, key])),
});

/** All this browser has kept for the site, as text. */
const storedIn = (page: Page) =>
  page.evaluate<string>(`(async () => {
    const all = [JSON.stringify(localStorage), JSON.stringify(sessionStorage), document.cookie, location.href,
      JSON.stringify(history.state), ...(await caches.keys())];
    for (const { name } of await indexedDB.databases()) {
      const db = await new Promise((done) => { const open = indexedDB.open(name); open.onsuccess = () => done(open.result); });
      for (const store of db.objectStoreNames)
        all.push(await new Promise((done) => { const get = db.transaction(store).objectStore(store).getAll(); get.onsuccess = () => done(JSON.stringify(get.result)); }));
      db.close();
    }
    return all.join("\\n");
  })()`);

async function nothingKept(page: Page, keys: ReadonlyArray<Uint8Array>) {
  const stored = Buffer.from(await storedIn(page));
  for (const [name, value] of Object.entries(secrets(keys)))
    if (traces(value).some((trace) => stored.includes(trace)))
      throw new Error(`${name} is kept on this device`);
}

async function type(page: Page) {
  for (const [label, value] of Object.entries({ ...TYPED, Expires: EXPIRES }))
    await page.getByLabel(label, { exact: true }).fill(value);
}

const lockIt = (page: Page) => page.getByRole("button", { name: "Lock it with your passkey" });
const openIt = (page: Page) => page.getByRole("button", { name: "Open it with your passkey" });
const number = (page: Page) => page.getByText(TYPED["Passport number"], { exact: true });

/** As if they went to another tab, and back. */
const look = (page: Page, state: "hidden" | "visible") =>
  page.evaluate(`Object.defineProperty(document, "visibilityState", { configurable: true, get: () => "${state}" });
    document.dispatchEvent(new Event("visibilitychange"))`);

let devices: CDPSession;
let phone = "";
let key = "";
let wire: Awaited<ReturnType<typeof watchWire>>;
let keys: Array<Uint8Array> = [];
let passport = "";

/** Which of their two passkeys is at hand. */
const atHand = async (id: string) => {
  for (const authenticatorId of [phone, key])
    await devices.send("WebAuthn.setAutomaticPresenceSimulation", {
      authenticatorId,
      enabled: authenticatorId === id,
    });
};

export default {
  empty: true,
  next: "/",
  steps: [
    {
      name: "a device that can't make the lock is told so, and nothing is locked or sent",
      run: async (_, { another }) => {
        const { page, signIn } = await another();
        const own = await useRealPasskeys(page);
        await addDevice(own, { prf: false });
        await signIn("/lock");
        const watched = await watchWire(page);
        await type(page);
        await lockIt(page).click();
        await page
          .getByRole("alert")
          .filter({ hasText: "can't make the lock, so nothing was saved" })
          .waitFor();
        const asked = await watched.requests();
        if (asked.includes("POST /api/lock/items")) throw new Error("something was sent all the same");
        const notes = await page.request.get(new URL("/api/notes", page.url()).href);
        if ((await notes.text()) !== '{"notes":[]}') throw new Error("something was kept all the same");
        const leaks = await watched.leaked(secrets([]));
        if (leaks.length > 0) throw new Error(leaks.join("; "));
      },
    },
    {
      name: "a file named like a passport is offered the lock before anything of it is sent",
      run: async (page) => {
        devices = await useRealPasskeys(page);
        phone = await addDevice(devices, { prf: true });
        await page.addInitScript(KEEP_KEYS);
        await page.reload();
        wire = await watchWire(page);
        await page.getByRole("button", { name: "Add", exact: true }).first().waitFor();
        await page.locator('input[aria-label="Files to add"]').first().setInputFiles(PDF);
        await page.getByRole("heading", { level: 1, name: "Add your passport" }).waitFor();
        await page.getByText(FILE).waitFor();
        await page.getByRole("button", { name: "This file isn't a passport or ID" }).waitFor();
        if ((await wire.requests()).includes("POST /api/files")) throw new Error("the file was uploaded");
      },
    },
    {
      name: "she types it once and it's locked",
      run: async (page) => {
        await lockIt(page).click();
        await page.getByText("Fill in “Passport number” first.").waitFor();
        await type(page);
        await lockIt(page).click();
        await page.getByRole("heading", { level: 1, name: "Locked." }).waitFor();
        await page
          .getByText("Kipi knows two things: it's a passport, and it expires on 4 May 2031.")
          .waitFor();
        await nothingKept(page, await keysIn(page));
        await page.getByRole("button", { name: "OK" }).click();
        await page.waitForURL(/\/n\/\w{26}$/);
        passport = page.url();
        await page.getByText("Kipi can't open it").waitFor();
        if (await number(page).count()) throw new Error("the number is on the page before it's opened");
      },
    },
    {
      name: "her passkey opens it, each time, and nothing of it stays on the device",
      run: async (page) => {
        const before = await checksIn(page);
        await openIt(page).click();
        await number(page).waitFor();
        await page.getByText("14 March 2001").waitFor();
        await page.locator(".lock-page canvas").first().waitFor();
        await nothingKept(page, await keysIn(page));
        await page.getByRole("button", { name: "Close it" }).click();
        await openIt(page).click();
        await number(page).waitFor();
        if ((await checksIn(page)) !== before + 2) throw new Error("it opened without a passkey check");
      },
    },
    {
      name: "it closes when she looks away, after a minute, and when she leaves",
      run: async (page) => {
        await look(page, "hidden");
        await number(page).waitFor({ state: "detached" });
        await look(page, "visible");
        await openIt(page).waitFor();

        await page.clock.install();
        await openIt(page).click();
        await number(page).waitFor();
        await page.clock.fastForward(59_000);
        if (!(await number(page).isVisible())) throw new Error("it closed before its minute was over");
        await page.clock.fastForward(2_000);
        await number(page).waitFor({ state: "detached" });
        await page.clock.resume();

        await openIt(page).click();
        await number(page).waitFor();
        await page.getByRole("link", { name: "Home", exact: true }).first().click();
        await number(page).waitFor({ state: "detached" });
        await page.goBack();
        await openIt(page).waitFor();
        if (await number(page).count()) throw new Error("it was still open when she came back");
      },
    },
    {
      name: "another of her passkeys is told which one to use, and is let in once it's open",
      run: async (page) => {
        keys = await keysIn(page);
        await page.goto(new URL("/account", page.url()).href);
        key = await addDevice(devices, { prf: true, transport: "usb" });
        await atHand(key);
        await page.getByRole("button", { name: /^Passkeys/ }).click();
        await page.getByRole("button", { name: "Add a passkey" }).click();
        await page.getByText("2 passkeys").waitFor();
        await page.goto(passport);
        await openIt(page).click();
        await page.getByText(/That passkey can't open your lock yet\. Use the one you added on/).waitFor();
        await atHand(phone);
        await page.getByRole("button", { name: "Use that one" }).click();
        await number(page).waitFor();
        await atHand(key);
        await page.getByRole("button", { name: "Let another passkey open it" }).click();
        await page.getByText("That passkey opens it now too").waitFor();
        await page.getByRole("button", { name: "Close it" }).click();
        await openIt(page).click();
        await number(page).waitFor();
        await page.getByRole("button", { name: "Close it" }).click();
        keys.push(...(await keysIn(page)));
      },
    },
    {
      name: "a removed passkey stops opening it, and she's told before the last one goes",
      run: async (page) => {
        await page.goto(new URL("/account", page.url()).href);
        const said: Array<string> = [];
        const answers = [true, true, false];
        page.on("dialog", (dialog) => {
          said.push(dialog.message());
          void (answers.shift() ? dialog.accept() : dialog.dismiss());
        });
        const list = page.getByRole("button", { name: /^Passkeys/ });
        await list.click();
        await page.getByRole("button", { name: "Remove" }).first().click();
        await list.filter({ hasText: "1 passkey" }).waitFor();
        const lock = await page.request.get(new URL("/api/lock", page.url()).href);
        const left = (await lock.text()).match(/"box":/g)?.length;
        if (left !== 1) throw new Error(`${left} passkeys have a copy of the key`);
        await list.click();
        const refused = page.waitForResponse((res) => res.url().endsWith("/account/passkeys/remove"));
        await page.getByRole("button", { name: "Remove" }).first().click();
        if ((await refused).status() !== 409) throw new Error("the last passkey went without a word");
        await list.filter({ hasText: "1 passkey" }).waitFor();
        if (said.length !== 3 || !said[2]?.includes("only passkey that opens your lock"))
          throw new Error(`she was told: ${said.join(" | ")}`);
      },
    },
    {
      name: "without her passkey's say it stays locked",
      run: async (page) => {
        await page.goto(passport);
        await devices.send("WebAuthn.setUserVerified", { authenticatorId: key, isUserVerified: false });
        await openIt(page).click();
        await page
          .getByRole("alert")
          .filter({ hasText: "No passkey answered, so it stays locked." })
          .waitFor();
        if (await number(page).count()) throw new Error("it opened all the same");
      },
    },
    {
      name: "she deletes it, and nothing the page ever sent holds a value, the file, or a key",
      run: async (page) => {
        await page.goto(passport);
        await page.getByRole("button", { name: "Delete" }).click();
        await page.getByRole("alertdialog").getByRole("button", { name: "Delete" }).click();
        await page.getByText("Deleted Passport").first().waitFor();
        const gone = await page.request.get(
          new URL(`/api/lock/items/${passport.split("/").at(-1)}`, page.url()).href,
        );
        if (gone.status() !== 404) throw new Error(`the deleted passport answered ${gone.status()}`);

        const asked = await wire.requests();
        for (const needed of ["POST /api/lock/items", "POST /api/lock/wraps", "POST /account/passkeys/add"])
          if (!asked.includes(needed)) throw new Error(`${needed} was never seen, so this proves nothing`);
        // At least the lock's key and one passkey's answer, or the search below looks for nothing.
        if (keys.filter((raw) => raw.length === 32 && raw.some((byte) => byte !== 0)).length < 4)
          throw new Error("the keys weren't caught");
        const leaks = await wire.leaked(secrets(keys));
        if (leaks.length > 0) throw new Error(leaks.join("; "));
      },
    },
    {
      name: "the search for them finds each kind of value when one is planted",
      run: async (page) => {
        const planted = { typed: TYPED["Passport number"], bytes: SCAN.subarray(64, 88), key: keys[0] ?? "" };
        for (const [name, value] of Object.entries(planted)) {
          const bytes = Buffer.from(value);
          const plants = {
            plain: bytes,
            base64: Buffer.from(
              Buffer.concat([Buffer.from("x"), bytes, Buffer.from("yz")]).toString("base64"),
            ),
            base64url: Buffer.from(Buffer.concat([Buffer.from("xy"), bytes]).toString("base64url")),
          };
          for (const [how, plant] of Object.entries(plants)) {
            await page.evaluate(
              (sent) =>
                fetch("/health", { method: "POST", body: new Uint8Array(sent) }).then(() => undefined),
              [...plant],
            );
            const found = await wire.leaked({ [`${name}, ${how}`]: value });
            if (!found.some((leak) => leak.endsWith("in POST /health")))
              throw new Error(`a planted ${name} in ${how} went by unseen`);
            wire = await watchWire(page);
          }
        }
        await page.evaluate((sent) => fetch(`/health?q=${sent}`).then(() => undefined), "XK1234567");
        if ((await wire.leaked({ typed: "XK1234567" })).length === 0)
          throw new Error("one planted in an address went by unseen");
      },
    },
  ],
} satisfies Scenario;
