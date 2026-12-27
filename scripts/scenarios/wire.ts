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
 * the browser doesn't hand over whole is an error, so nothing goes by unseen.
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
  page.on("websocket", (socket) =>
    socket.on("framesent", ({ payload }) =>
      sent.push({ what: "socket message", bytes: Buffer.from(payload) }),
    ),
  );
  return {
    /** What was sent since `watchWire`, by name. */
    requests: async () => {
      await Promise.all(reading);
      return sent.map(({ what }) => what);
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
