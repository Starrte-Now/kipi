import { describe, expect, it } from "vite-plus/test";

import { aiName, answerSaid, aroundOf, briefOf, partSaid, whenOf } from "./brief.ts";
import type { Sentence } from "./brief.ts";
import { Namer } from "./naming.ts";
import type { Told } from "./naming.ts";
import { notesAt, partOf, placeIn } from "./place.ts";
import type { Place } from "./place.ts";

const NOW = new Date(2026, 11, 26, 9).getTime();
const DAY = 86_400_000;
const note = (id: string, title: string, text: string, more: Partial<Told> = {}): Told => ({
  id,
  title,
  text,
  details: [],
  made: NOW,
  used: 0,
  replaced: false,
  ...more,
});
const day = (label: string, value: string) => [
  { field: label.toLowerCase(), label, value, day: value, words: false },
];

const NOTES = [
  note("flight", "Flight to Osaka", "Aiko has the window seat.", { details: day("Leaves", "2027-04-03") }),
  note("ryokan", "Ryokan booking", "Two nights in Kyoto. Aiko asked for it.", { used: 2, made: NOW - DAY }),
  note("garden", "The garden", "In Kyoto, with Aiko. Farid was ill.", { made: NOW - 9 * DAY }),
  note("lab", "Lab", "Then Farid called.", { made: NOW - 20 * DAY, used: 1 }),
];
const naming = new Namer().name(NOTES, NOW);
const asking = { naming, now: NOW, missing: () => 0 };
const read = (said: ReadonlyArray<Sentence>) =>
  said.map((parts) => parts.map((part) => (typeof part === "string" ? part : part.text)).join(""));
const on = (place: Place) => read(partSaid(place, partOf(place, naming, NOW), "Claude", asking));

describe("the record said back", () => {
  it("leads with the next date in the note's own words, then the names it comes back to", () => {
    expect(read(briefOf(asking, 0))).toEqual([
      "Next is Flight to Osaka, leaves 3 April.",
      "Your notes keep coming back to Aiko, Farid and Kyoto.",
    ]);
  });

  it("says how much of what a note needs is missing", () => {
    expect(read(briefOf({ ...asking, missing: () => 1 }, 0))[0]).toBe(
      "Next is Flight to Osaka, leaves 3 April, with 1 thing still missing.",
    );
  });

  it("has something to say of a first note, and leads back to names someone hid", () => {
    const first = [note("one", "Dentist", "On Main Street.")];
    const alone = { ...asking, naming: new Namer().name(first, NOW) };
    expect(read(briefOf(alone, 0))).toEqual([
      "The latest is Dentist.",
      "A name that keeps turning up gets a page of its own here.",
    ]);
    expect(read(briefOf(alone, 2))[1]).toBe("See the 2 names you hid.");
  });

  it("says what comes up with a name, and what an AI used of its notes", () => {
    expect(on({ name: "Kyoto" })).toEqual([
      "The latest is Ryokan booking.",
      "It comes up with Aiko and Farid.",
      "Claude used 1 of these this week.",
    ]);
    expect(on({ name: ["Aiko", "Lab"] })[0]).toBe("No note mentions both any more.");
  });

  it("answers what is typed, and says so when nothing does", () => {
    const place = { q: "kyoto" };
    const { notes } = notesAt(place, naming, NOTES, NOW);
    expect(read(answerSaid(place, notes, "Claude", asking))).toEqual([
      "2 notes mention “kyoto”.",
      "It comes up with Aiko and Farid.",
    ]);
    expect(read(answerSaid({ q: "Lisbon" }, [], "Claude", asking))).toEqual([
      "Nothing mentions “Lisbon” yet.",
    ]);
    expect(read(answerSaid({ q: "Lisbon", name: "Aiko" }, [], "Claude", asking))).toEqual([
      "Nothing mentions “Lisbon” in Aiko.",
    ]);
  });
});

describe("around a note", () => {
  it("names what it mentions, what is like it, and its place in the list it was opened from", () => {
    const { said, falls } = aroundOf("ryokan", { naming, now: NOW }, { notes: NOTES, label: "your notes" });
    expect(read(said)).toEqual(["It mentions Aiko and Kyoto."]);
    expect(falls && read([falls])).toEqual(["In your notes, between The garden and Flight to Osaka."]);
    const kyoto = partOf({ name: "Kyoto" }, naming, NOW);
    const inKyoto = aroundOf("ryokan", { naming, now: NOW }, { notes: kyoto, label: "Kyoto" });
    expect(read(inKyoto.said)[1]).toBe("A related note is Flight to Osaka.");
    expect(inKyoto.falls && read([inKyoto.falls])).toEqual(["The newest in Kyoto, after The garden."]);
  });

  it("tells two notes of one name apart by their days", () => {
    const twins = [
      note("a", "Call", "With Aiko."),
      note("b", "Call", "With Aiko.", { made: NOW - DAY }),
      note("c", "Plan", "Ask Aiko."),
    ];
    const { said } = aroundOf(
      "c",
      { naming: new Namer().name(twins, NOW), now: NOW },
      { notes: [], label: "" },
    );
    expect(read(said)[1]).toBe("Related notes are Call, Yesterday and Call, Today.");
  });
});

const idsOf = (place: Place) => partOf(place, naming, NOW).map(({ id }) => id);
describe("the parts of the record", () => {
  it("holds for every name, and for a week's work", () => {
    expect(idsOf({ name: ["Aiko", "Farid"] })).toEqual(["garden"]);
    expect(idsOf({ week: "used" })).toEqual(["ryokan", "lab"]);
    expect(idsOf({ week: "new" })).toEqual(["ryokan"]);
    expect(idsOf({ name: "Farid", week: "used" })).toEqual(["lab"]);
  });

  it("looks beyond what Home lists only when all of the record is asked", () => {
    const diary = note("diary", "26 December", "Wrote to Aiko.");
    const ids = (place: Place) => notesAt(place, naming, [...NOTES, diary], NOW).notes.map(({ id }) => id);
    expect(ids({ q: "wrote" })).toEqual(["diary"]);
    expect(ids({ q: "wrote", name: "Aiko" })).toEqual([]);
  });

  it("takes from an address only what it knows", () => {
    expect(placeIn({ name: ["Aiko", 7, {}], week: "never", q: 2027, any: "yes", view: "names" })).toEqual({
      name: ["Aiko", "7"],
      q: "2027",
      view: "names",
    });
    expect(placeIn({ name: "Aiko", q: "" })).toEqual({ name: "Aiko" });
  });
});

it("says a day as people do", () => {
  expect([0, 1, 2, 7, 400].map((days) => whenOf(NOW - days * DAY, NOW))).toEqual([
    "Today",
    "Yesterday",
    "Thursday",
    "19 Dec",
    "21 Nov 2025",
  ]);
});

it("calls one AI it knows by name, and any other your AI", () => {
  expect(aiName(["claude.ai"])).toBe("Claude");
  expect(aiName(["acme-agent"])).toBe("Your AI");
  expect(aiName(["claude.ai", "chatgpt.com"])).toBe("Your AI");
});
