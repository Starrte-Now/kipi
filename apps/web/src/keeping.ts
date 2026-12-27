import { patch } from "@kipi/core";
import type { SyncClient } from "@kipi/sync";

import { ask, errorOf, jsonPost } from "./ask.ts";
import { stringField } from "./decode.ts";
import { commitEdit, withBody } from "./fields.ts";
import { arrival, saveOnline } from "./record.ts";

interface Words {
  readonly title: string;
  readonly text: string;
}

interface Said {
  readonly kept: boolean;
  readonly problem?: string;
}

const NAMED = 80;
const UNSAVED = "That didn't save. It's still here.";
/** What a note is called before anyone names it: the start of its first line. */
const titleOf = ({ title, text }: Words) => {
  const line = title.trim() || (text.trim().split("\n")[0] ?? "").trim();
  return line.length > NAMED ? `${line.slice(0, NAMED).trimEnd()}…` : line;
};

/** Makes a plain note, and says what went wrong if it couldn't. */
export async function keepNote(id: string, title: string, text = ""): Promise<string | undefined> {
  const made = await ask(
    "/api/notes",
    {
      ...jsonPost({ id, type: "Fact", fields: { title }, text }),
      // The page may be on its way out.
      keepalive: true,
    },
    stringField("noteId"),
  );
  if (made.kind !== "ok") return errorOf(made, UNSAVED);
  await arrival(id);
  return undefined;
}

/**
 * A new note on its way into the record. The first save makes it, and each one after changes it, one at a time, so
 * what is typed meanwhile goes with the next.
 */
export class Keeping {
  readonly #id: string;
  readonly #changed: (said: Said) => void;
  #words: Words;
  #sent: Words | undefined;
  #going: Promise<string | undefined> | undefined;

  constructor(id: string, words: Words, changed: (said: Said) => void) {
    this.#id = id;
    this.#words = words;
    this.#changed = changed;
  }

  get words(): Words {
    return this.#words;
  }

  write(words: Words): void {
    this.#words = words;
  }

  /** Something in it that the record doesn't have. */
  get waits(): boolean {
    return (
      titleOf(this.#words) !== "" &&
      (this.#words.title !== this.#sent?.title || this.#words.text !== this.#sent.text)
    );
  }

  /** The note's id once everything typed so far is in the record, or undefined if it couldn't be. */
  keep(client: SyncClient): Promise<string | undefined> {
    this.#going ??= this.#save(client).finally(() => {
      this.#going = undefined;
    });
    return this.#going;
  }

  async #save(client: SyncClient): Promise<string | undefined> {
    while (this.waits) {
      const words = this.#words;
      const problem = this.#sent ? await this.#edit(client, words) : await this.#create(words);
      if (problem !== undefined) {
        this.#changed({ kept: false, problem });
        return undefined;
      }
      this.#sent = words;
    }
    if (!this.#sent) return undefined;
    this.#changed({ kept: true });
    return this.#id;
  }

  #create(words: Words): Promise<string | undefined> {
    return keepNote(this.#id, titleOf(words), words.text);
  }

  async #edit(client: SyncClient, words: Words): Promise<string | undefined> {
    // Made, but not here yet. The next words, or leaving, try again.
    if (client.working(this.#id) === undefined) return UNSAVED;
    const body = words.text.trim();
    return commitEdit(
      client,
      this.#id,
      (raw) => ({
        raw: withBody(
          patch(raw, [{ op: "set", path: ["title"], value: titleOf(words) }]),
          body === "" ? "" : `${body}\n`,
        ),
      }),
      saveOnline,
    );
  }
}
