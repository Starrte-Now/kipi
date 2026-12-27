import { describe, expect, it } from "vite-plus/test";

import { manifest, tab, IELTS_2025, IELTS_2026 } from "../test/tab.ts";
import { lineOf } from "./lines.ts";
import { notesOf } from "./record.ts";
import { overviewOf } from "./review.ts";
import { meIn, textOf, toldOf } from "./told.ts";

const raw = (id: string, type: string, title: string, fields = "", body = "") => ({
  id,
  path: `facts/${id}.md`,
  raw: `---\nid: ${id}\ntype: ${type}\ntitle: ${title}\n${fields}---\n${body}`,
});
const read = (...notes: ReadonlyArray<ReturnType<typeof raw>>) => {
  const { client } = tab(...notes);
  const { items } = overviewOf(client, manifest, Date.UTC(2026, 11, 26));
  return {
    client,
    again: () => toldOf(client, { manifest, files: [], items, used: new Map([[IELTS_2026.id, 3]]) }),
  };
};

describe("a note as Home reads it", () => {
  it("has its details as its page says them, with what holds the record together left out", () => {
    const told = read(IELTS_2025, IELTS_2026).again();
    const [newer, older] = told;
    expect(newer?.id).toBe(IELTS_2026.id);
    expect(newer?.used).toBe(3);
    expect(older?.replaced).toBe(true);
    const values = new Map(newer?.details.map(({ label, value }) => [label, value]));
    expect(values.get("Overall")).toBe("8.0");
    expect(values.get("Listening")).toBe("8.5");
    expect(values.get("Date")).toBe("2 November 2026");
    expect([...values.keys()]).not.toContain("Sources");
    expect([...values.keys()]).not.toContain("Replaces");
    expect(newer?.details.find(({ field }) => field === "expires")?.day).toBe("2028-11-02");
  });

  it("reads again only what changed", () => {
    const { client, again } = read(IELTS_2025, raw("01M6AFACT0PIAN0GRADE8NNNNN", "Fact", "Piano"));
    const [before] = again();
    client.edit("01M6AFACT0PIAN0GRADE8NNNNN", raw("01M6AFACT0PIAN0GRADE8NNNNN", "Fact", "Violin").raw, "");
    const after = again();
    expect(after.map(({ title }) => title)).toContain("Violin");
    expect(after.find(({ id }) => id === before?.id)?.details === before?.details).toBe(
      before?.id === IELTS_2025.id,
    );
  });

  it("says nothing of what is locked but its title and when it ends, and leaves questions out", () => {
    const told = read(
      raw(
        "01M6AFACT0PIAN0GRADE8NNNNN",
        "LockedDocument",
        "Passport",
        "sealed: c2VjcmV0\nexpires: 2030-01-02\n",
        "c2VjcmV0",
      ),
      raw("01M6AFACT0PIAN0GRADE9NNNNN", "Question", "Which centre?", "status: open\n"),
    ).again();
    expect(told).toHaveLength(1);
    expect(JSON.stringify(told)).not.toContain("c2VjcmV0");
    expect(told[0]?.details.map(({ field }) => field)).toEqual(["expires"]);
  });

  it("reads markdown as the words in it", () => {
    expect(
      textOf(
        "# Plan\n\n- [ ] Ask **Dr Okafor**\n> See [the form](https://example.edu/a)\n\n---\n* _Soon_, [[facts/a|the lab]]",
      ),
    ).toBe("# Plan\nAsk Dr Okafor\nSee the form\nSoon, the lab");
  });

  it("knows whose record it is", () => {
    const { client } = read(
      raw(
        "01M6AFACT0PIAN0GRADE8NNNNN",
        "Profile",
        "LinkedIn",
        "name: Nadia Karim\nurl: https://example.org\n",
      ),
    );
    expect(meIn(notesOf(client))).toEqual(["Nadia Karim", "Nadia", "Karim"]);
  });
});

describe("a note's line in a list", () => {
  const note = {
    id: "a",
    title: "Bike shop",
    text: "# Prices\nA new lock is 45. They fix the broken lock for 12.",
    details: [{ field: "open", label: "Open", value: "9 to 5", words: false }],
    made: 0,
    used: 0,
    replaced: false,
  };
  const words = (...asked: ReadonlyArray<RegExp>) =>
    lineOf(
      note,
      asked.map((says) => ({ says })),
    );

  it("is its first words, or its details when it has none", () => {
    expect(words()).toEqual([{ text: "A new lock is 45. They fix the broken lock for 12." }]);
    expect(lineOf({ ...note, text: "" })).toEqual([{ text: "Open: 9 to 5" }]);
  });

  it("is the sentence that says what was asked, with the words lit", () => {
    expect(words(/broken lock/iu)).toEqual([
      { text: "They fix the " },
      { text: "broken lock", hit: true },
      { text: " for 12." },
    ]);
    expect(words(/9 to/iu)).toEqual([{ text: "Open: " }, { text: "9 to", hit: true }, { text: " 5" }]);
  });

  it("keeps the words in sight in a long paragraph", () => {
    const long = `${"word ".repeat(120)}Kyoto at last ${"word ".repeat(60)}`;
    const line = lineOf({ ...note, text: long }, [{ says: /Kyoto/u }]);
    expect(line.find(({ hit }) => hit)?.text).toBe("Kyoto");
    expect(line[0]?.text.startsWith("…")).toBe(true);
    expect(line[0]?.text.length).toBeLessThan(80);
  });
});
