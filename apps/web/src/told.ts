import { headline, splitNote, str, ulidTime } from "@kipi/core";
import type { Fields, Item, Manifest } from "@kipi/core";
import type { SyncClient } from "@kipi/sync";
import { useDeferredValue, useMemo, useState } from "react";

import { fieldsOf, inputOf, partsOf, wordsOf } from "./fields.ts";
import type { Field } from "./fields.ts";
import { asWritten, SCORES } from "./glance.ts";
import { markOf, useMine } from "./mine.ts";
import { fieldLabel, nameOf, plainLine } from "./names.ts";
import { Namer } from "./naming.ts";
import type { Detail, Naming, Told } from "./naming.ts";
import type { Ai } from "./offer.ts";
import { fileOf, notesOf, useRecord, useRecordVersion } from "./record.ts";
import type { FileItem, NoteView } from "./record.ts";
import { overviewOf } from "./review.ts";

/** What holds the record together, and nothing anyone would look for or carry off. */
const INSIDE = new Set([
  "title",
  "file",
  "sources",
  "requirements",
  "supersedes",
  "supersedes_rev",
  "proves",
  "extracted",
  "synced",
  "portal_login",
]);
const DAY = /^\d{4}-\d{2}-\d{2}$/;

function detailOf(field: Field, headed: string): Detail | undefined {
  const { name, part, spec, value } = field;
  if (value === undefined || value === null || spec.kind === "relation" || spec.kind === "requirements")
    return undefined;
  const raw = inputOf(value);
  if (raw === "" || raw.startsWith("secret:")) return undefined;
  const said = wordsOf(part ?? name, value, spec);
  return {
    field: part === undefined ? name : `${name}.${part}`,
    label: fieldLabel(part ?? name),
    value: SCORES.includes(name) ? asWritten({ headline: headed }, said) : said,
    // A list of the type's own choices, or an address, names nothing.
    words:
      typeof value === "string" && !spec.values && name !== "kind" && !/^\S+:\S|^[\d\s./:-]+$|@/.test(raw),
    ...(typeof value === "string" && DAY.test(value) && { day: value }),
  };
}

/** A note's text as someone reads it, a line for each of its lines, with headings still marked as such. */
export const textOf = (body: string) =>
  body
    .replaceAll(/!?\[\[?([^\][]*)\]\]?(?:\([^)\s]*\))?/g, (_, words: string) => words.split("|").at(-1) ?? "")
    .split("\n")
    .map((line) =>
      line
        .replace(/^\s*(?:[-*+]|\d+[.)])\s+(?:\[[ x]\]\s+)?|^\s*>\s?/i, "")
        .replace(/^#{2,6}\s+/, "# ")
        .replaceAll(/(\*\*|__|`|~~)(.+?)\1/g, "$2")
        .replaceAll(/(?<![\p{L}\p{N}])[*_]([^*_]+)[*_](?![\p{L}\p{N}])/gu, "$1")
        .trim(),
    )
    .filter((line) => line !== "" && !/^(?:```|---+$|\|[-| :]+\|$)/.test(line))
    .join("\n");

type Words = Omit<Told, "used" | "replaced">;
interface Known {
  readonly raw: string;
  readonly manifest: Manifest | null;
  readonly file: FileItem | undefined;
  readonly words: Words;
}
const read = new WeakMap<SyncClient, Map<string, Known>>();

function wordsIn(note: NoteView, data: Fields, manifest: Manifest | null, file: FileItem | undefined): Words {
  const headed = headline({ id: note.id, path: note.path, data }, manifest);
  const locked = data["type"] === "LockedDocument";
  return {
    id: note.id,
    title: plainLine(nameOf(str(data["title"]) ?? note.path.split("/").at(-1) ?? note.path, file)),
    details: fieldsOf(data, manifest)
      .filter(({ name }) => !INSIDE.has(name) && (!locked || name === "expires"))
      .flatMap((field) => {
        const parts = partsOf(field, data);
        return (parts.length > 0 ? parts : [field]).flatMap((one) => detailOf(one, headed) ?? []);
      }),
    text: locked ? "" : textOf(splitNote(note.raw).body),
    made: ulidTime(note.id),
  };
}

/** Every note as Home reads it. One that hasn't changed isn't read again. */
export function toldOf(
  client: SyncClient | undefined,
  {
    manifest,
    files,
    items,
    used,
  }: {
    readonly manifest: Manifest | null;
    readonly files: ReadonlyArray<FileItem>;
    readonly items: ReadonlyArray<Pick<Item, "noteId" | "superseded">>;
    readonly used: ReadonlyMap<string, number>;
  },
): ReadonlyArray<Told> {
  if (!client) return [];
  const before = read.get(client);
  const known = new Map<string, Known>();
  const replaced = new Set(items.flatMap(({ noteId, superseded }) => (superseded ? [noteId] : [])));
  const told = notesOf(client).flatMap((note) => {
    if (!note.data || note.data["type"] === "Question") return [];
    const file = fileOf(files, note.path, note.data["file"]);
    const last = before?.get(note.id);
    const same = last?.raw === note.raw && last.manifest === manifest && last.file === file;
    const one = same
      ? last
      : { raw: note.raw, manifest, file, words: wordsIn(note, note.data, manifest, file) };
    known.set(note.id, one);
    return [{ ...one.words, used: used.get(note.id) ?? 0, replaced: replaced.has(note.id) }];
  });
  read.set(client, known);
  // By the day it was kept, the newest first.
  return told.toSorted((a, b) => b.made - a.made || (a.id < b.id ? 1 : -1));
}

/** Whose record it is, as it says itself. Nearly every note is about them, so their name leads nowhere. */
export function meIn(notes: ReadonlyArray<NoteView>): ReadonlyArray<string> {
  const names = notes.flatMap(({ data }) =>
    data?.["type"] === "Me"
      ? [str(data["name"]) ?? str(data["title"]) ?? ""]
      : data?.["type"] === "Profile"
        ? [str(data["name"]) ?? ""]
        : [],
  );
  return [...new Set(names.flatMap((name) => [name, ...name.split(/\s+/)]))].filter(
    (name) => name.length > 1,
  );
}

export interface Home {
  /** The record, newest first, and the names in it. */
  readonly naming: Naming;
  /** The names someone hid, to bring back. */
  readonly hidden: ReadonlyArray<string>;
  /** The record, and what only Find goes through: the diary, what agents wrote down, what came in. */
  readonly every: ReadonlyArray<Told>;
  readonly items: ReadonlyMap<string, Item>;
  readonly now: number;
}

const namer = new Namer();
let last: { readonly on: ReadonlyArray<unknown>; readonly home: Home } | undefined;
/** A page and what is around it ask at once, and the next page asks the same again. */
function once(on: ReadonlyArray<unknown>, work: () => Home): Home {
  if (last && on.every((one, i) => Object.is(one, last?.on[i]))) return last.home;
  last = { on, home: work() };
  return last.home;
}

const HOUR_MS = 3_600_000;

export function useHome(ai: Ai): Home {
  const { client, manifest, files, proposals } = useRecord();
  const [now] = useState(Date.now);
  // Typing in a note changes the record on every key. What stands around it can follow a moment later.
  const version = useDeferredValue(useRecordVersion());
  const mine = useMine();
  const uses = JSON.stringify(ai?.used?.notes ?? []);
  const hour = Math.floor(now / HOUR_MS);
  return useMemo(
    () =>
      once([client, manifest, files, proposals, version, uses, mine.hidden, hour], () => {
        const { items } = overviewOf(client, manifest, now, proposals);
        const byId = new Map(items.map((item) => [item.noteId, item]));
        const used = new Map(ai?.used?.notes.map(({ id, times }) => [id, times]));
        const every = toldOf(client, { manifest, files, items, used });
        const listed = every.filter(({ id }) => byId.has(id));
        const me = meIn(notesOf(client));
        const all = namer.name(listed, now, { me });
        const off = new Set(mine.hidden);
        const hidden = all.names.flatMap(({ name }) => (off.has(markOf(name)) ? [name] : []));
        return {
          naming: hidden.length > 0 ? namer.name(listed, now, { me, hidden }) : all,
          hidden,
          every,
          items: byId,
          now,
        };
      }),
    // oxlint-disable-next-line react/exhaustive-deps -- `uses` is what `ai` says of notes, and stays while it does.
    [client, manifest, files, proposals, version, uses, mine.hidden, hour, now],
  );
}
