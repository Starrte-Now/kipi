import type { Page } from "playwright";

interface Sent {
  readonly what: string;
  readonly bytes: Buffer;
}

/** The base64 every alignment of these bytes has in common with any text around them, in both alphabets. */
function encoded(bytes: Buffer): Array<string> {
  return [0, 1, 2].flatMap((shift) => {
    const text = Buffer.concat([Buffer.alloc(shift), bytes])
      .toString("base64")
      .replace(/=+$/, "");
    // The first and last characters also hold bits of what stands beside it.
    const stable = text.slice(
      shift === 0 ? 0 : shift + 1,
      bytes.length % 3 === (3 - shift) % 3 ? undefined : -1,
    );
    return [stable, stable.replaceAll("+", "-").replaceAll("/", "_")];
  });
}

/** Every way a value could be written where it shouldn't be: as it is, in a URL, in hex and in either base64. */
export function traces(value: string | Uint8Array): Array<Buffer> {
  const bytes = Buffer.from(value);
  const texts = [encodeURIComponent(bytes.toString("latin1")), bytes.toString("hex"), ...encoded(bytes)];
  return [bytes, ...texts.map((text) => Buffer.from(text))];
}

/**
 * Everything the page sends from here on: each request's address, headers and body, and each message on a socket. A body
 * the browser doesn't hand over whole is an error, so nothing goes by unseen. A socket that is open already is never
 * seen, so this comes before the page is loaded.
 */
export async function watchWire(page: Page) {
  const sent: Array<Sent> = [];
  const reading: Array<Promise<void>> = [];
  page.on("request", (request) => {
    const what = `${request.method()} ${new URL(request.url()).pathname}`;
    const body = request.postDataBuffer();
    sent.push({ what, bytes: Buffer.concat([Buffer.from(`${request.url()}\n`), body ?? Buffer.alloc(0)]) });
    reading.push(
      request.allHeaders().then((headers) => {
        sent.push({ what: `${what} headers`, bytes: Buffer.from(JSON.stringify(headers)) });
        // Some requests don't say how long they are. One that sends something and has no body here was missed.
        const said = headers["content-length"];
        const whole =
          body === null
            ? request.method() === "GET" || said === "0"
            : said === undefined || Number(said) === body.byteLength;
        if (!whole)
          sent.push({ what: `${what} UNSEEN`, bytes: Buffer.from(`${body?.byteLength ?? 0} of ${said}`) });
      }),
    );
  });
  page.on("websocket", (socket) => {
    const what = `SOCKET ${new URL(socket.url()).pathname}`;
    sent.push({ what: `${what} opened`, bytes: Buffer.from(socket.url()) });
    socket.on("framesent", ({ payload }) => sent.push({ what, bytes: Buffer.from(payload) }));
  });
  return {
    /** What was sent since `watchWire`, by name. */
    requests: async () => {
      await Promise.all(reading);
      return sent.map(({ what }) => what);
    },
    /** Starts over with nothing seen, still watching what is open. */
    forget: async () => {
      await Promise.all(reading);
      sent.length = 0;
    },
    /** Which of these secrets turned up, and in what. */
    leaked: async (secrets: Readonly<Record<string, string | Uint8Array>>) => {
      await Promise.all(reading);
      const unseen = sent.filter(({ what }) => what.endsWith("UNSEEN"));
      if (unseen.length > 0)
        throw new Error(
          `not seen whole: ${unseen.map(({ what, bytes }) => `${what} ${bytes.toString()}`).join()}`,
        );
      return Object.entries(secrets).flatMap(([name, value]) => {
        const all = traces(value);
        return sent.flatMap(({ what, bytes }) =>
          all.some((trace) => bytes.includes(trace)) ? [`${name} in ${what}`] : [],
        );
      });
    },
  };
}

/**
 * All this browser has kept for the site, piece by piece: every value in every database and every cached answer, bytes
 * and files among them. One of a kind this can't look inside is an error.
 */
const STORED = `(async () => {
  const found = [];
  const bytes = (where, value) => {
    let text = "";
    for (const byte of value) text += String.fromCharCode(byte);
    found.push({ where, base64: btoa(text) });
  };
  const text = (where, value) => bytes(where, new TextEncoder().encode(String(value)));
  const walk = async (where, value, seen = new Set()) => {
    if (typeof value !== "object" || value === null) return text(where, value);
    if (seen.has(value)) return;
    seen.add(value);
    if (value instanceof ArrayBuffer) return bytes(where, new Uint8Array(value));
    // A database keeps the whole buffer behind a view, not only the part it shows.
    if (ArrayBuffer.isView(value)) return bytes(where, new Uint8Array(value.buffer));
    if (value instanceof Blob) {
      text(where, value.type + " " + (value.name ?? ""));
      return bytes(where, new Uint8Array(await value.arrayBuffer()));
    }
    if (value instanceof Date) return text(where, value.getTime());
    const plain = [Object.prototype, Array.prototype, null].includes(Object.getPrototypeOf(value));
    if (!plain && !(value instanceof Map) && !(value instanceof Set))
      throw new Error(where + " holds a " + value.constructor.name + ", which can't be looked inside");
    for (const [key, inside] of plain ? Object.entries(value) : value.entries()) {
      await walk(where, key, seen);
      await walk(where, inside, seen);
    }
  };
  const asked = (request) => new Promise((done, failed) => {
    request.onsuccess = () => done(request.result);
    request.onerror = () => failed(request.error);
  });
  await walk("localStorage", { ...localStorage });
  await walk("sessionStorage", { ...sessionStorage });
  text("a cookie", document.cookie);
  text("the address", location.href);
  await walk("history", history.state);
  for (const name of await caches.keys()) {
    text("Cache Storage", name);
    const cache = await caches.open(name);
    for (const request of await cache.keys()) {
      text("Cache Storage", request.url);
      await walk("Cache Storage", [...request.headers]);
      const answer = await cache.match(request, { ignoreVary: true });
      await walk("Cache Storage", [...answer.headers]);
      bytes("Cache Storage", new Uint8Array(await answer.arrayBuffer()));
    }
  }
  for (const { name } of await indexedDB.databases()) {
    text("IndexedDB", name);
    const db = await asked(indexedDB.open(name));
    for (const store of db.objectStoreNames) {
      const at = () => db.transaction(store).objectStore(store);
      await walk("IndexedDB", await asked(at().getAllKeys()));
      await walk("IndexedDB", await asked(at().getAll()));
    }
    db.close();
  }
  return found;
})()`;

/** Which of these secrets this browser has kept for the site, and where. */
export async function keptOnDevice(page: Page, secrets: Readonly<Record<string, string | Uint8Array>>) {
  const stored = await page.evaluate<Array<{ where: string; base64: string }>>(STORED);
  const pieces = stored.map(({ where, base64 }) => ({ where, bytes: Buffer.from(base64, "base64") }));
  return Object.entries(secrets).flatMap(([name, value]) => {
    const all = traces(value);
    const places = pieces.filter(({ bytes }) => all.some((trace) => bytes.includes(trace)));
    return [...new Set(places.map(({ where }) => where))].map((where) => `${name} in ${where}`);
  });
}
