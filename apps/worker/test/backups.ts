import { createHash } from "node:crypto";
import { execFileSync } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

import { type } from "arktype";
import { expect } from "vite-plus/test";

import type { Miniflare } from "../../../scripts/miniflare.ts";

export const ORIGIN = "https://kipi.test";
const Challenge = type({ needsApproval: "true", challenge: "string" });

const dir = mkdtempSync(join(tmpdir(), "kipi-backup-"));
process.once("exit", () => rmSync(dir, { recursive: true, force: true }));

interface Sending {
  readonly method?: string;
  readonly body?: string | Uint8Array;
  readonly passkey?: string;
  readonly headers?: Readonly<Record<string, string>>;
}

/** A request from this person's own tab. */
export const send = (mf: Miniflare, user: string, path: string, init: Sending = {}) =>
  mf.dispatchFetch(`${ORIGIN}${path}`, {
    method: init.method ?? "GET",
    headers: {
      cookie: `user=${user}${init.passkey ? `; proof=${init.passkey}` : ""}`,
      origin: ORIGIN,
      ...init.headers,
    },
    ...(init.body !== undefined && { body: init.body }),
  });
export const post = (mf: Miniflare, user: string, path: string, body: object = {}) =>
  send(mf, user, path, { method: "POST", body: JSON.stringify(body) });

/** Asks, signs what comes back as the site does, and asks again. */
export async function signed(mf: Miniflare, user: string, path: string, body: object = {}) {
  const asked = await post(mf, user, path, body);
  expect(asked.status, await asked.clone().text()).toBe(409);
  const { challenge } = Challenge.assert(await asked.json());
  return send(mf, user, path, {
    method: "POST",
    body: JSON.stringify({ ...body, challenge }),
    passkey: challenge,
  });
}

const UNZIP = `import json, sys, zipfile
z = zipfile.ZipFile(sys.argv[1])
assert z.testzip() is None
z.extractall(sys.argv[2])
print(json.dumps(z.namelist()))`;

/** Takes this person's backup and opens the zip. */
export async function download(mf: Miniflare, user: string) {
  const { token } = type({ token: "string" }).assert(await (await signed(mf, user, "/api/backup")).json());
  const zip = await send(mf, user, `/api/backup/${token}`);
  expect(zip.headers.get("content-disposition")).toMatch(/^attachment; filename="kipi-backup-.*\.zip"$/);
  const [file, out] = [join(dir, `${user}.zip`), join(dir, user)];
  writeFileSync(file, new Uint8Array(await zip.arrayBuffer()));
  const names = type("string.json.parse")
    .to("string[]")
    .assert(execFileSync("python3", ["-I", "-c", UNZIP, file, out], { encoding: "utf8" }));
  const read = (name: string) => readFileSync(join(out, name));
  expect((await send(mf, user, `/api/backup/${token}`)).status, "a download works once").toBe(404);
  return { names, read, index: read("kipi-backup.json"), seal: read("kipi-backup.seal").toString() };
}

export const digestOf = (bytes: Uint8Array) => createHash("sha256").update(bytes).digest("hex");
