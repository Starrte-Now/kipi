import { describe, expect, it } from "vite-plus/test";

import { ahead, answerTo, detailsFor, toHand } from "./asking.ts";
import { leading, Namer, namesIn, near, sharing, together } from "./naming.ts";
import type { Detail, Told } from "./naming.ts";

const NOW = Date.UTC(2026, 11, 27, 9);
const DAY = 86_400_000;

interface Written {
  readonly t: string;
  readonly x?: string;
  readonly d?: number;
  readonly f?: Readonly<Record<string, string>>;
  readonly used?: number;
  readonly replaced?: boolean;
}

const detail = ([label, value]: readonly [string, string]): Detail => ({
  field: label.toLowerCase(),
  label,
  value,
  words: !/\d/.test(value),
  ...(/^\d{4}-\d\d-\d\d$/.test(value) && { day: value }),
});
const told = (notes: ReadonlyArray<Written>): ReadonlyArray<Told> =>
  notes.map(({ t, x = "", d = 0, f = {}, used = 0, replaced = false }, i) => ({
    id: `n${i}`,
    title: t,
    text: x,
    details: Object.entries(f).map(detail),
    made: NOW - d * DAY,
    used,
    replaced,
  }));
const naming = (notes: ReadonlyArray<Written>, options = {}) => new Namer().name(told(notes), NOW, options);
const namesOf = (notes: ReadonlyArray<Written>) => naming(notes).names.map(({ name }) => name);

const TRIP: ReadonlyArray<Written> = [
  { t: "Flight to Osaka", x: "Lands at Kansai late. Aiko said she would wait.", f: { Leaves: "2027-04-03" } },
  { t: "Ryokan Yamabuki booking", x: "Two nights in Kyoto. Doors open early.", f: { "Doors open": "3 pm" } },
  { t: "Call with Aiko", x: "She will be in Kyoto from Friday. Ask about the garden.", d: 1 },
  { t: "Thesis chapter two", x: "Dr. Okafor wants the method first. Farid has the data.", d: 2 },
  { t: "Letter for the grant", x: "Asked Dr Okafor again, before the break.", d: 4 },
  { t: "Lab notes", x: "Farid ran it twice. The broken lock is still there.", d: 6 },
  { t: "Broken lock", x: "Told Farid. A new broken lock costs more.", d: 9 },
  { t: "Old Street flat", x: "Saw the flat near Old Street with Aiko.", d: 12 },
  { t: "York, a day out", x: "The train to York was late.", d: 15 },
  { t: "New York visa", x: "Only for New York. Friday is the interview.", d: 16 },
  { t: "New York packing", x: "Cold in New York.", d: 17 },
  { t: "York again", x: "We liked York.", d: 18 },
];

describe("the names a record keeps coming back to", () => {
  it("finds people and places wherever they are said, and no everyday word", () => {
    const names = namesOf(TRIP);
    expect(names).toEqual(
      expect.arrayContaining(["Aiko", "Farid", "Dr Okafor", "Kyoto", "New York", "York"]),
    );
    for (const word of ["She", "Friday", "Doors", "Two", "Letter", "The", "Only", "Old"])
      expect(names).not.toContain(word);
  });

  it("takes no date for a name", () => {
    const names = namesOf([
      { t: "IELTS Academic, November 2026", x: "Sat in Oslo." },
      { t: "Report, November 2026", x: "Sent to Oslo." },
    ]);
    expect(names).toEqual(["Oslo"]);
  });

  it("counts only the notes that say it, so New York is no visit to York", () => {
    const { by } = naming(TRIP);
    expect(by.get("York")?.ids).toEqual(["n8", "n11"]);
    expect(by.get("New York")?.ids).toEqual(["n9", "n10"]);
  });

  it("knows Dr. Okafor and Dr Okafor for one person, and drops the bare surname", () => {
    const { by } = naming(TRIP);
    expect(by.get("Dr Okafor")?.ids).toEqual(["n3", "n4"]);
    expect(by.has("Okafor")).toBe(false);
  });

  it("says a subject in full, and gives it only the notes with the words", () => {
    const { by } = naming([...TRIP, { t: "Lock again", x: "The broken lock is fixed." }]);
    expect(by.get("Broken lock")?.ids).toEqual(["n5", "n6", "n12"]);
  });

  it("reads scripts with no capitals", () => {
    const names = namesOf([
      { t: "京都の旅館", x: "京都に泊まる。", f: { 場所: "京都" } },
      { t: "京都の庭", x: "愛子と京都へ。" },
      { t: "三者面談", x: "田中さんと面談。" },
      { t: "面談の準備", x: "資料を用意する。" },
    ]);
    expect(names).toContain("京都");
    expect(names).toContain("面談");
  });

  it("leaves out whose record it is, and a name someone hid", () => {
    const notes = [
      { t: "Reference", x: "Written for Nadia Karim by Aiko." },
      { t: "Prize", x: "Given to Nadia Karim, with Aiko there." },
    ];
    expect(namesOf(notes)).toContain("Nadia Karim");
    const without = naming(notes, { me: ["Nadia Karim", "Nadia", "Karim"], hidden: ["Aiko"] });
    expect(without.names.map(({ name }) => name)).toEqual([]);
  });

  it("follows a note as it changes", () => {
    const namer = new Namer();
    const notes = told(TRIP);
    expect(namer.name(notes, NOW).by.get("Kyoto")?.ids).toEqual(["n1", "n2"]);
    const changed = notes.map((note) => (note.id === "n0" ? { ...note, text: "Then on to Kyoto." } : note));
    expect(namer.name(changed, NOW).by.get("Kyoto")?.ids).toEqual(["n0", "n1", "n2"]);
    expect(namer.name(changed.slice(3), NOW).by.has("Kyoto")).toBe(false);
  });

  it("leads with names that cover different ground", () => {
    const top = leading(naming(TRIP));
    expect(top).toHaveLength(3);
    expect(top.map(({ name }) => name)).toContain("Farid");
  });

  it("goes from a name to what comes up with it, to both, and to the notes like one", () => {
    const all = naming(TRIP);
    const aiko = all.by.get("Aiko")?.ids ?? [];
    expect(together(all, ["Aiko"], aiko)).toEqual([]);
    const okafor = all.by.get("Dr Okafor")?.ids ?? [];
    expect(together(all, ["Dr Okafor"], okafor)).toContainEqual({ name: "Farid", count: 1 });
    expect(sharing(all, ["Aiko", "Kyoto"])).toEqual(["n2"]);
    expect(near(all, "n1")).toEqual(["n2"]);
    expect(
      namesIn(all, "Dinner with aiko? No, Aiko and Farid.")
        .map(({ name }) => name)
        .toSorted(),
    ).toEqual(["Aiko", "Farid"]);
  });
});

describe("asking for something", () => {
  const all = naming(TRIP);
  const ask = (text: string, notes = all.notes) => answerTo(text, notes, all);

  it("keeps words typed side by side together, and offers the rest", () => {
    const notes = told([{ t: "The broken lock" }, { t: "A lock, not broken" }, { t: "Lockdown, unbroken" }]);
    const answer = answerTo("broken lock", notes, { names: [] });
    expect(answer.ids).toEqual(["n0"]);
    expect(answer.apart).toBe(3);
    expect(answerTo("broken lock", notes, { names: [] }, true).ids).toEqual(["n0", "n1", "n2"]);
    expect(answerTo("lock broken", notes, { names: [] }).ids).toEqual(["n0", "n1", "n2"]);
  });

  it("means a name when a name is typed", () => {
    expect(ask("york").ids).toEqual(["n8", "n11"]);
    expect(ask("dr okafor").ids).toEqual(["n3", "n4"]);
  });

  it("takes a day, a time and a number whole", () => {
    const notes = told([
      { t: "Dinner 8 April" },
      { t: "Dinner 18 April" },
      { t: "Dinner 4 April, table 8" },
      { t: "Doors at 4 pm" },
      { t: "Doors at 14 pm" },
      { t: "Paid 1210" },
      { t: "Paid 210" },
    ]);
    const idsFor = (text: string) => answerTo(text, notes, { names: [] }).ids;
    expect(idsFor("8 April")).toEqual(["n0"]);
    expect(idsFor("dinner april 8")).toEqual(["n0"]);
    expect(idsFor("doors 4pm")).toEqual(["n3"]);
    expect(idsFor("210")).toEqual(["n6"]);
  });

  it("never breaks on what someone types", () => {
    for (const text of ["(", "a[", "*", "\\", "8 april (", ".", "“", "3.", " "])
      expect(() => ask(text)).not.toThrow();
  });

  it("hands over the details that answer it, and none that don't", () => {
    const notes = told([
      { t: "Ryokan", f: { "Doors open": "3 pm", Room: "204" } },
      { t: "Old ryokan", f: { Room: "9" }, replaced: true },
    ]);
    const hand = (text: string) =>
      detailsFor(answerTo(text, notes, { names: [] }), notes).map(({ detail: { value } }) => value);
    expect(hand("room")).toEqual(["204"]);
    expect(hand("204")).toEqual(["204"]);
    expect(hand("205")).toEqual([]);
    expect(hand("ryokan")).toEqual(
      ["3 pm", "204"].toSorted((a, b) => Number(/^\d+$/.test(a)) - Number(/^\d+$/.test(b))),
    );
  });
});

describe("what is to hand", () => {
  const notes = told([
    { t: "Boiler", f: { Code: "77 41" }, d: 30, used: 2 },
    { t: "Lease", f: { Ends: "2027-01-09", Flat: "4B" }, d: 3 },
    { t: "Old lease", f: { Ends: "2026-12-30", Flat: "4A" }, replaced: true },
    { t: "Grant", f: { Deadline: "2026-12-29", Status: "Submitted" } },
    { t: "Passed", f: { Ends: "2026-12-01" } },
  ]);
  it("looks ahead to the next date, whatever it's called, and past what's settled or replaced", () => {
    expect(ahead(notes, NOW).map(({ note }) => note.title)).toEqual(["Lease"]);
  });
  it("puts what was carried off before first, and the next date last", () => {
    const [first, again] = [[], [{ id: "n1", field: "flat" }]].map((copied) =>
      toHand(notes, { every: notes, copied, now: NOW }).map(({ detail: { value } }) => value),
    );
    expect(first).toEqual(["77 41", "4B", "2027-01-09"]);
    expect(again).toEqual(["4B", "77 41"]);
  });
});
