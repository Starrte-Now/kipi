import { runInNewContext } from "node:vm";

import { describe, expect, it } from "vite-plus/test";

import { authScript, landing } from "./pages.ts";

const ORIGIN = "https://kipi.test";
const CLERK = "https://example-1.clerk.accounts.dev";

describe("landing after sign-in", () => {
  it("goes back to Clerk's authorize step for an MCP client, and nowhere else on Clerk", () => {
    const authorize = `${CLERK}/oauth/authorize-with-immediate-redirect?client_id=c1&state=s1`;
    expect(landing(authorize, ORIGIN, CLERK)).toBe(authorize);
    expect(landing(`${CLERK}/oauth/authorize?client_id=c1`, ORIGIN, CLERK)).toBe(
      `${CLERK}/oauth/authorize?client_id=c1`,
    );
    for (const elsewhere of [
      `${CLERK}/v1/tickets/accept?ticket=t1`,
      `${CLERK}/oauth/authorize/../../v1/tickets/accept`,
      `${CLERK}/`,
      "https://example-1.clerk.accounts.dev.evil.example/oauth/authorize",
      "http://example-1.clerk.accounts.dev/oauth/authorize",
      "https://evil.example/oauth/authorize",
      "//evil.example/oauth/authorize",
      String.raw`/\evil.example`,
      "javascript:alert(1)",
    ])
      expect(landing(elsewhere, ORIGIN, CLERK)).toBe(`${ORIGIN}/`);
    expect(landing(authorize, ORIGIN)).toBe(`${ORIGIN}/`);
  });

  it("stays on this origin for the site's own pages, and lands on Today without one", () => {
    expect(landing("/approvals/a1?x=1", ORIGIN, CLERK)).toBe(`${ORIGIN}/approvals/a1?x=1`);
    expect(landing(null, ORIGIN, CLERK)).toBe(`${ORIGIN}/`);
    expect(landing("", ORIGIN, CLERK)).toBe(`${ORIGIN}/`);
  });
});

interface KipiAuth {
  ready: Promise<void>;
  accounts: () => Promise<{
    list: ReadonlyArray<{ user: string; name: string; current: boolean }>;
    canAdd: boolean;
  }>;
  use: (session: string) => Promise<boolean>;
  leave: (user?: string) => Promise<string>;
  signIn: (element: object, landsOn: string, adding?: boolean) => boolean;
  passkeySignIn: () => Promise<boolean>;
}

/** `/auth.js` in a browser that runs one passkey request at a time, with a Clerk form that opens an autofill request
 * unless told it isn't supported and, like the real one, leaves it open when unmounted (#273). */
async function signInBrowser() {
  let pending = false;
  let shown: Promise<void> | undefined;
  const get = async ({ mediation }: { mediation?: string }) => {
    if (pending) throw new DOMException("A request is already pending.", "OperationError");
    pending = true;
    if (mediation === "conditional") return new Promise(() => {});
    pending = false;
    return { toJSON: () => ({ id: "passkey-1" }) };
  };
  const sessions: Array<string> = [];
  const asked: Array<string | undefined> = [];
  const Clerk = {
    __internal_isWebAuthnAutofillSupported: async () => true,
    load: async () => {},
    mountSignIn: (_element: object, { oidcPrompt }: { oidcPrompt?: string }) => {
      asked.push(oidcPrompt);
      shown = Clerk.__internal_isWebAuthnAutofillSupported().then((supported) => {
        if (supported) get({ mediation: "conditional" }).catch(() => {});
      });
    },
    unmountSignIn: () => {},
    client: {
      signIn: {
        create: async ({ ticket }: { ticket: string }) => ({
          status: "complete",
          createdSessionId: `session for ${ticket}`,
        }),
      },
    },
    setActive: async ({ session }: { session: string }) => void sessions.push(session),
  };
  const window: { Clerk: typeof Clerk; kipiAuth?: KipiAuth } = { Clerk };
  const script = authScript({
    dev: false,
    clerk: { key: "pk_test_fixture", frontendApi: "https://clerk.kipi.test" },
  });
  runInNewContext(await script.text(), {
    window,
    getComputedStyle: () => ({ getPropertyValue: () => " #000" }),
    document: {
      documentElement: {},
      createElement: () => ({ dataset: {} }),
      head: { append: (tag: { onload: () => void }) => tag.onload() },
    },
    navigator: { credentials: { get } },
    PublicKeyCredential: { parseRequestOptionsFromJSON: (options: unknown) => options },
    fetch: async (path: string) =>
      Response.json(path.endsWith("/options") ? { options: {} } : { ticket: "ticket-1" }),
  });
  if (!window.kipiAuth) throw new Error("auth.js set no kipiAuth");
  return { auth: window.kipiAuth, sessions, asked, formShown: () => shown };
}

describe("signing in with a passkey", () => {
  it("isn't refused by the browser because Clerk's form is waiting for autofill", async () => {
    const { auth, sessions, formShown } = await signInBrowser();
    await auth.ready;
    auth.signIn({}, "/account");
    await formShown();
    expect(await auth.passkeySignIn()).toBe(true);
    expect(sessions).toEqual(["session for ticket-1"]);
  });
});

it("asks Google which account only when one is being added", async () => {
  const { auth, asked } = await signInBrowser();
  await auth.ready;
  auth.signIn({}, "/");
  auth.signIn({}, "/", true);
  expect(asked).toEqual([undefined, "select_account"]);
});

/** `/auth.js` with these people signed in, and what it does to the sessions and to this browser's copies. */
async function withSessions(users: ReadonlyArray<string>, singleSessionMode = false) {
  const people = users.map((name) => ({
    id: `s-${name}`,
    user: { id: name, fullName: name, primaryEmailAddress: { emailAddress: `${name}@example.org` } },
  }));
  const did: Array<string> = [];
  const Clerk = {
    __internal_environment: { authConfig: { singleSessionMode } },
    load: async () => {},
    client: { signedInSessions: people },
    session: people[0],
    setActive: async ({ session }: { session: string }) => {
      did.push(`open ${session}`);
      Clerk.session = people.find(({ id }) => id === session);
    },
    signOut: async (which?: { sessionId: string }) => void did.push(`sign out ${which?.sessionId ?? "all"}`),
  };
  const window: { Clerk: typeof Clerk; kipiAuth?: KipiAuth } = { Clerk };
  const script = authScript({
    dev: false,
    clerk: { key: "pk_test_fixture", frontendApi: "https://clerk.kipi.test" },
  });
  const copies = ["kipi:ada:0", "kipi:ada:1", "kipi:adam:0", "kipi:grace:0", "other"];
  runInNewContext(await script.text(), {
    window,
    document: {
      createElement: () => ({ dataset: {} }),
      head: { append: (tag: { onload: () => void }) => tag.onload() },
    },
    localStorage: {
      setItem: (key: string, user: string) => {
        if (key === "kipi:user") did.push(`remember ${user}`);
      },
      removeItem: () => void did.push("remember nobody"),
    },
    BroadcastChannel: class {
      postMessage = (said: string) => void did.push(`tell tabs ${said}`);
    },
    indexedDB: {
      databases: async () => copies.map((name) => ({ name })),
      deleteDatabase: (name: string) => {
        did.push(`delete ${name}`);
        const request: { onsuccess?: () => void } = {};
        queueMicrotask(() => request.onsuccess?.());
        return request;
      },
    },
  });
  if (!window.kipiAuth) throw new Error("auth.js set no kipiAuth");
  return { auth: window.kipiAuth, did };
}

describe("several accounts on one browser", () => {
  it("lists who is signed in, and offers another only where Clerk keeps several", async () => {
    const { auth } = await withSessions(["ada", "grace"]);
    expect(await auth.accounts()).toMatchObject({
      list: [
        { user: "ada", current: true },
        { user: "grace", current: false },
      ],
      canAdd: true,
    });
    expect(await (await withSessions(["ada"], true)).auth.accounts()).toMatchObject({ canAdd: false });
  });

  it("opens another account and says so to every tab, and never one that isn't signed in", async () => {
    const { auth, did } = await withSessions(["ada", "grace"]);
    expect(await auth.use("s-grace")).toBe(true);
    expect(did).toEqual(["open s-grace", "remember grace"]);
    expect(await auth.use("s-mallory")).toBe(false);
  });

  it("signs out of one account alone, and deletes only its copies", async () => {
    const { auth, did } = await withSessions(["ada", "grace"]);
    expect(await auth.leave()).toBe("/");
    expect(did).toEqual([
      "open s-grace",
      "sign out s-ada",
      "remember grace",
      "tell tabs signed-out ada",
      "delete kipi:ada:0",
      "delete kipi:ada:1",
    ]);
  });

  it("signs nobody out for a page about an account that isn't the open one", async () => {
    const { auth, did } = await withSessions(["ada", "grace"]);
    expect(await auth.leave("grace")).toBe("/account");
    expect(did).toEqual([]);
  });

  it("signs out of the last account and leaves no copy of anyone's record", async () => {
    const { auth, did } = await withSessions(["ada"]);
    expect(await auth.leave()).toBe("/sign-in");
    expect(did.slice(0, 3)).toEqual(["sign out all", "tell tabs signed-out", "remember nobody"]);
    expect(did.filter((one) => one.startsWith("delete"))).toHaveLength(4);
  });
});

const create = async ({ ticket }: { ticket: string }) => ({ status: "complete", createdSessionId: ticket });
const parse = (options: object) => ({ ...options });

describe("what a passkey's extensions answered", () => {
  const SECRET = "cHJmLXNlY3JldC1vZi10aGUtbG9jaw";
  /** `/auth.js` in a browser whose passkeys answer every ceremony with the lock's secret, and every body it sent. */
  async function browser(mode: { dev: boolean; hasPasskey: boolean }) {
    const sent: Array<{ path: string; body: string }> = [];
    const asked: Array<unknown> = [];
    const answer = async ({ publicKey }: { publicKey: { extensions?: unknown } }) => {
      asked.push(publicKey.extensions);
      return {
        toJSON: () => ({
          id: "passkey-1",
          clientExtensionResults: { prf: { enabled: true, results: { first: SECRET } } },
        }),
      };
    };
    const Clerk = { load: async () => {}, setActive: async () => {}, client: { signIn: { create } } };
    interface Ceremonies extends KipiAuth {
      passkey: (action: string) => Promise<boolean>;
      addPasskey: () => Promise<boolean>;
    }
    const window: { Clerk: typeof Clerk; kipiAuth?: Ceremonies } = { Clerk };
    const clerk = { key: "pk_test_fixture", frontendApi: "https://clerk.kipi.test" };
    runInNewContext(await authScript({ dev: mode.dev, ...(!mode.dev && { clerk }) }).text(), {
      window,
      document: {
        createElement: () => ({ dataset: {} }),
        head: { append: (tag: { onload: () => void }) => tag.onload() },
      },
      navigator: { credentials: { get: answer, create: answer } },
      PublicKeyCredential: { parseRequestOptionsFromJSON: parse, parseCreationOptionsFromJSON: parse },
      fetch: async (path: string, { body }: { body: string }) => {
        sent.push({ path, body });
        if (!path.endsWith("/options")) return Response.json({ ticket: "ticket-1" });
        return Response.json(
          mode.hasPasskey || path.startsWith("/sign-in")
            ? { options: {} }
            : { options: {}, registration: {} },
        );
      },
    });
    if (!window.kipiAuth) throw new Error("auth.js set no kipiAuth");
    return { auth: window.kipiAuth, sent, asked };
  }

  it.each([
    ["checking a change", { dev: false, hasPasskey: true }, "/account/passkeys/check"],
    ["a first approval, which makes one", { dev: false, hasPasskey: false }, "/account/passkeys/add"],
  ] as const)("never leaves the page when %s", async (_, mode, path) => {
    const { auth, sent } = await browser(mode);
    expect(await auth.passkey("change-1")).toBe(true);
    const last = sent.at(-1);
    expect(last?.path).toBe(path);
    expect(JSON.parse(last?.body ?? "")).toEqual({
      response: { id: "passkey-1", clientExtensionResults: {} },
    });
    expect(JSON.stringify(sent)).not.toContain(SECRET);
  });

  it("never leaves the page when signing in, or adding a passkey with Clerk or in a dev session", async () => {
    const signing = await browser({ dev: false, hasPasskey: true });
    expect(await signing.auth.passkeySignIn()).toBe(true);
    expect(signing.sent.map(({ path }) => path)).toContain("/sign-in/passkey/check");
    const adding = await browser({ dev: false, hasPasskey: true });
    const dev = await browser({ dev: true, hasPasskey: true });
    for (const { auth, sent, asked } of [adding, dev]) {
      expect(await auth.addPasskey()).toBe(true);
      expect(sent.at(-1)?.path).toBe("/account/passkeys/add");
      // It's still asked for, or some devices could never make the lock with this passkey.
      expect(asked).toEqual([{ prf: {} }]);
    }
    expect(JSON.stringify([signing.sent, adding.sent, dev.sent])).not.toContain(SECRET);
  });
});
