export interface Program {
  readonly id: string;
  readonly title: string;
  /** Its public page's heading. */
  readonly heading: string;
  readonly kind: "university" | "scholarship";
  /** The day it closes, as an application keeps it. */
  readonly deadline: string;
  readonly closes: string;
  readonly site: string;
  /** What the person should know of how sure this is. */
  readonly note?: string;
  readonly checkedOn: string;
  readonly sources: ReadonlyArray<{ readonly what: string; readonly url: string }>;
  /**
   * `check` is one the record can answer for certain. Anything it can't is the person's to tick, such as an average
   * the program converts by its own table: calling that ready would be a guess.
   */
  readonly requirements: ReadonlyArray<{
    readonly need: string;
    readonly check?: Readonly<Record<string, string>>;
  }>;
}

/** Programs read from their own official pages, by hand. Read them again before each round. */
export const PROGRAMS: ReadonlyArray<Program> = [
  {
    id: "turkiye-masters",
    title: "Türkiye Scholarships, master's",
    heading: "What Türkiye Scholarships asks of master's applicants",
    kind: "scholarship",
    deadline: "2027-02-20",
    closes: "20 February",
    site: "https://www.turkiyeburslari.gov.tr",
    note: "Its calendar says 10 January to 20 February and gives no year, so check the date there.",
    checkedOn: "2026-12-27",
    sources: [
      { what: "the criteria", url: "https://www.turkiyeburslari.gov.tr/scholarshipsprograms" },
      { what: "the documents", url: "https://www.turkiyeburslari.gov.tr/applysteps" },
      { what: "the calendar", url: "https://www.turkiyeburslari.gov.tr/calendar" },
    ],
    requirements: [
      { need: "Under 30" },
      { need: "An average of 75% or more, or 90% for medicine, dentistry and pharmacy" },
      { need: "Not a Turkish citizen, now or before" },
      { need: "Not already studying at this level in Türkiye" },
      {
        need: "ID card or passport, valid when it closes",
        check: { type: "IdDocument", valid_on: "deadline" },
      },
      { need: "A photo from the last year" },
      { need: "Diploma, or a temporary graduation certificate" },
      { need: "Transcript", check: { type: "Document", kind: "transcript" } },
      { need: "Language or admission test results, if your program asks for them" },
    ],
  },
];

/** An application to a program, as the note Kipi keeps. */
export const applicationTo = (program: Program) => ({
  type: "Application",
  fields: {
    title: program.title,
    kind: program.kind,
    deadline: program.deadline,
    portal: program.site,
    status: "researching",
    requirements: program.requirements.map(({ need, check }) => ({ need, check: check ?? "manual" })),
  },
  text: `\nRead from ${program.sources.map(({ what, url }) => `[${what}](${url})`).join(", ")} on ${program.checkedOn}.${
    program.note ? ` ${program.note}` : ""
  } Kipi isn't part of the program, so check its own pages before you send anything.\n`,
});
