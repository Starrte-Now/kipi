import { afterEach, beforeEach, expect, it, vi } from "vite-plus/test";
import { userEvent } from "vite-plus/test/browser";

import { render } from "../../test/render.tsx";
import { tab } from "../../test/tab.ts";
import { adding } from "../adding.ts";
import { forgetOffered } from "../offered.ts";
import { api, useRecord } from "../record.ts";
import { AddFile } from "./AddFile.tsx";
import { AddLocked } from "./AddLocked.tsx";
import { CompanyHome } from "./Company.tsx";
import { LockedNote } from "./Locked.tsx";

vi.mock(import("../record.ts"), async (original) => ({
  ...(await original()),
  api: vi.fn(),
  arrival: vi.fn(async () => {}),
  refresh: vi.fn(async () => {}),
  useRecord: vi.fn(),
}));

const NUMBER = "XK1234567";
const TYPED = {
  "Passport number": NUMBER,
  "Given names": "NADIA",
  Surname: "KARIM",
  "Birth date": "2001-03-14",
  Nationality: "Utopian",
  Issued: "2021-05-05",
  Expires: "2031-05-04",
};

const ACME = {
  id: "acme",
  name: "Acme Robotics",
  role: "owner",
  members: [{ id: "priya", name: "Priya Nair", role: "owner", joinedAt: 0, you: true }],
  invites: [],
};
const COMPANY_FILES = "/api/companies/acme/record/files";

/** The record's side, which keeps what it's sent as it came. */
function server() {
  const wraps: Array<object> = [];
  const items = new Map<string, { lockId: string; details: string; scan: Uint8Array }>();
  const sent: Array<{ path: string; body: string }> = [];
  vi.mocked(api).mockImplementation(async (path, init) => {
    const headers = new Headers(init?.headers);
    if (init?.method === "POST") {
      const body = init.body instanceof Uint8Array ? new TextDecoder("latin1").decode(init.body) : init.body;
      sent.push({ path, body: `${headers.get("x-lock-item") ?? ""}${typeof body === "string" ? body : ""}` });
    }
    if (path === "/api/lock")
      return Response.json({ wraps, passkeys: [{ credentialId: "cGhvbmU", addedAt: 0, transports: [] }] });
    if (path === "/api/companies/acme") return Response.json(ACME);
    if (path === "/api/companies/acme/record/notes") return Response.json({ notes: [] });
    if (path === "/api/companies/acme/record/schema") return Response.json({ manifest: null });
    if (path === COMPANY_FILES && init?.method === "POST")
      return Response.json({ file: { sha256: "a".repeat(64) } });
    if (path === "/api/lock/items") {
      const { noteId, wrap, lockId, details } = JSON.parse(headers.get("x-lock-item") ?? "");
      if (wrap) wraps.push(wrap);
      items.set(noteId, {
        lockId,
        details,
        scan: init?.body instanceof Uint8Array ? init.body : new Uint8Array(),
      });
      return Response.json({ noteId });
    }
    const item = items.get(path.split("/")[4] ?? "");
    if (!item) return Response.json({ error: "Not found" }, { status: 404 });
    if (path.endsWith("/scan")) return new Response(new Uint8Array(item.scan));
    return Response.json({ lockId: item.lockId, details: item.details, scan: item.scan.length > 0 });
  });
  return { sent, noteId: () => [...items.keys()][0] ?? "" };
}

/** A passkey that answers each check, with the lock's secret where the device can make one. */
function passkey(prf: boolean) {
  return vi.spyOn(navigator.credentials, "get").mockImplementation(async () => {
    const answer: PublicKeyCredential = Object.create(PublicKeyCredential.prototype, {
      id: { value: "cGhvbmU" },
      getClientExtensionResults: {
        value: () => (prf ? { prf: { results: { first: new Uint8Array(32).fill(7).buffer } } } : {}),
      },
    });
    return answer;
  });
}

beforeEach(() => {
  vi.mocked(useRecord).mockReturnValue({
    client: tab().client,
    status: "live",
    manifest: null,
    files: [],
    filesLoaded: true,
    schemaLoaded: true,
    proposals: [],
  });
});
afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
  forgetOffered();
});

type Screen = Awaited<ReturnType<typeof render>>;
async function lock(screen: Screen) {
  for (const [label, value] of Object.entries(TYPED))
    await screen.getByLabelText(label, { exact: true }).fill(value);
  await screen.getByRole("button", { name: "Lock it with your passkey" }).click();
}
const page = (noteId: string) => (
  <LockedNote
    client={tab().client}
    noteId={noteId}
    data={{ title: "Passport", expires: "2031-05-04" }}
    online
  />
);

it("locks nothing where the passkey can't make the lock, and says so", async () => {
  const { sent } = server();
  passkey(false);
  await using screen = await render(<AddLocked kind="passport" />);
  await lock(screen);
  await expect
    .element(screen.getByRole("alert"))
    .toHaveTextContent("This device or passkey can't make the lock, so nothing was saved or sent.");
  expect(sent).toEqual([]);
  await expect.element(screen.getByLabelText("Passport number")).toHaveValue(NUMBER);
});

it("sends only boxes, the kind and the expiry, and needs a passkey each time it opens", async () => {
  const { sent, noteId } = server();
  const asked = passkey(true);
  {
    await using screen = await render(<AddLocked kind="passport" />);
    await lock(screen);
    await expect.element(screen.getByRole("heading", { name: "Locked." })).toBeVisible();
    await expect
      .element(screen.getByText(/Kipi knows two things: it's a passport, and it expires on 4 May 2031\.$/))
      .toBeVisible();
  }
  expect(sent.map(({ path }) => path)).toEqual(["/api/lock/items"]);
  const { Expires: _known, ...unknown } = TYPED;
  for (const value of Object.values(unknown)) expect(sent[0]?.body).not.toContain(value);
  await using screen = await render(page(noteId()));
  const open = screen.getByRole("button", { name: "Open it with your passkey" });
  for (const checks of [2, 3]) {
    await open.click();
    await expect.element(screen.getByText(NUMBER)).toBeVisible();
    expect(asked).toHaveBeenCalledTimes(checks);
    await screen.getByRole("button", { name: "Close it" }).click();
    await expect.element(screen.getByText(NUMBER)).not.toBeInTheDocument();
  }
});

it.each([
  ["after a minute", () => vi.advanceTimersByTime(60_000)],
  [
    "when the tab is hidden",
    () => {
      vi.spyOn(document, "visibilityState", "get").mockReturnValue("hidden");
      document.dispatchEvent(new Event("visibilitychange"));
    },
  ],
  ["when the page is left", () => dispatchEvent(new Event("pagehide"))],
])("forgets what it opened %s", async (_, away) => {
  const { noteId } = server();
  passkey(true);
  {
    await using screen = await render(<AddLocked kind="passport" />);
    await lock(screen);
    await expect.element(screen.getByRole("heading", { name: "Locked." })).toBeVisible();
  }
  await using screen = await render(page(noteId()));
  vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] });
  await screen.getByRole("button", { name: "Open it with your passkey" }).click();
  await expect.element(screen.getByText(NUMBER)).toBeVisible();
  away();
  expect(screen.container.textContent).not.toContain(NUMBER);
});

it("offers the lock for a file named like a passport, and adds it as a file only once it's said not to be one", async () => {
  server();
  const add = vi.spyOn(adding, "add").mockResolvedValue([]);
  const passport = new File(["scan"], "passport.pdf", { type: "application/pdf" });
  const grades = new File(["marks"], "transcript.pdf", { type: "application/pdf" });
  await using screen = await render(<AddFile />);
  await userEvent.upload(screen.getByLabelText("Add files"), [passport, grades]);
  await vi.waitFor(() => expect(screen.router.state.location.pathname).toBe("/lock"));
  expect(add.mock.calls).toEqual([[[grades]]]);
  await screen.rerender(<AddLocked kind="passport" />);
  await expect.element(screen.getByText("passport.pdf")).toBeVisible();
  await screen.getByRole("button", { name: "This file isn't a passport or ID" }).click();
  await vi.waitFor(() => expect(add.mock.calls).toEqual([[[grades]], [[passport]]]));
});

it.each([
  ["passport.pdf", "passport"],
  ["national-id.pdf", "national-id"],
  ["National ID.jpg", "national-id"],
  ["ID.pdf", "national-id"],
  ["nid front.png", "national-id"],
  ["Nadia_NID.pdf", "national-id"],
  ["my ID (2).jpg", "national-id"],
  ["NationalIDCard.png", "national-id"],
  ["driving licence.pdf", "national-id"],
])("sends nothing of a file called %s before the lock is offered for it", async (name, kind) => {
  const add = vi.spyOn(adding, "add").mockResolvedValue([]);
  await using screen = await render(<AddFile />);
  await userEvent.upload(screen.getByLabelText("Add files"), new File(["scan"], name));
  await vi.waitFor(() =>
    expect(screen.router.state.location).toMatchObject({ pathname: "/lock", search: { kind } }),
  );
  expect(add).not.toHaveBeenCalled();
});

it.each(["video.mp4", "ideas.pdf", "grid.png", "David.jpg", "paid invoice.pdf", "visa.pdf"])(
  "adds a file called %s with no word about the lock",
  async (name) => {
    const add = vi.spyOn(adding, "add").mockResolvedValue([]);
    const file = new File(["bytes"], name);
    await using screen = await render(<AddFile />);
    await userEvent.upload(screen.getByLabelText("Add files"), file);
    await vi.waitFor(() => expect(add.mock.calls).toEqual([[[file]]]));
    expect(screen.router.state.location.pathname).not.toBe("/lock");
  },
);

/** Picks a passport on the company's page, which opens the lock's. */
async function pickForCompany(screen: Screen) {
  await userEvent.upload(
    screen.getByLabelText("Add a file"),
    new File(["scan"], "passport.pdf", { type: "application/pdf" }),
  );
  await vi.waitFor(() => expect(screen.router.state.location.pathname).toBe("/lock"));
  await screen.rerender(<AddLocked kind="passport" />);
  await expect.element(screen.getByText("passport.pdf")).toBeVisible();
}

it("offers the lock for a passport picked for a company, and adds it there only once that's said", async () => {
  const { sent } = server();
  await using screen = await render(<CompanyHome companyId="acme" />);
  await pickForCompany(screen);
  expect(sent).toEqual([]);
  await screen.getByRole("button", { name: "Add it to Acme Robotics" }).click();
  await vi.waitFor(() => expect(screen.router.state.location.pathname).toBe("/c/acme"));
  expect(sent.map(({ path }) => path)).toEqual([COMPANY_FILES]);
});

it("keeps a passport picked for a company in the person's own lock, and the company gets nothing", async () => {
  const { sent } = server();
  passkey(true);
  await using screen = await render(<CompanyHome companyId="acme" />);
  await pickForCompany(screen);
  await lock(screen);
  await expect.element(screen.getByRole("heading", { name: "Locked." })).toBeVisible();
  expect(sent.map(({ path }) => path)).toEqual(["/api/lock/items"]);
});

it("adds any other file to a company at once", async () => {
  const { sent } = server();
  await using screen = await render(<CompanyHome companyId="acme" />);
  await userEvent.upload(screen.getByLabelText("Add a file"), new File(["terms"], "contract.pdf"));
  await vi.waitFor(() => expect(sent.map(({ path }) => path)).toEqual([COMPANY_FILES]));
});
