import type { ToolName } from "./tools.ts";

/** Each tool as a person sees it, where their AI asks to use it. */
export const TITLES: Readonly<Record<ToolName, string>> = {
  describe: "See what's in your record",
  query: "List notes",
  get: "Open notes",
  search: "Search your record",
  related: "Follow links between notes",
  ask: "Answer from your record",
  draft: "Gather facts for a draft or a form",
  add: "Add to your inbox",
  create: "Add a note",
  import: "Import notes",
  update: "Change or delete notes",
  undo: "Undo a change",
  organize: "Organize your record",
  request_info: "Ask you a question",
  inbox: "File your inbox",
  photos: "Look at photos you allowed",
  fill_form: "Fill a form through Kipi's extension",
  log: "Log finished work",
  report: "Tell the Kipi team about a problem",
  company: "Work in a company's record",
};

/** What only adds. The rest that write can change or remove what's there, so a client may ask first. */
const ADDS: ReadonlySet<ToolName> = new Set([
  "add",
  "create",
  "import",
  "request_info",
  "log",
  "report",
  "fill_form",
]);

export const hintsOf = (name: ToolName, reads: boolean) => ({
  title: TITLES[name],
  readOnlyHint: reads,
  destructiveHint: !reads && !ADDS.has(name),
  // A form's page is somewhere out on the web. Everything else stays in the record.
  openWorldHint: name === "fill_form",
});
