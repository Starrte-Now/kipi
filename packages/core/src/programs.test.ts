import { expect, it } from "vite-plus/test";

import { BUILT_IN_TYPES, parseRequirement, requirementsOf, validate } from "./index.ts";
import { applicationTo, PROGRAMS } from "./programs.ts";

const NOW = Date.UTC(2026, 11, 27);
const note = (id: string, data: Record<string, string>) => ({ id, path: `x/${id}.md`, data });

it.each(PROGRAMS)("$id makes an application Kipi can keep and check", (program) => {
  const { type, fields } = applicationTo(program);
  const data = { id: "01M7E81W00SN8N2F46M3RWBZCV", type, ...fields };
  expect(validate({ schema_version: 1, types: BUILT_IN_TYPES }, data)).toEqual([]);
  for (const requirement of fields.requirements)
    expect(parseRequirement(requirement)).not.toHaveProperty("invalid");
  expect(program.sources.every(({ url }) => url.startsWith(program.site))).toBe(true);
});

it("counts only what the record proves, and leaves the rest for the person to tick", () => {
  const [program] = PROGRAMS;
  if (!program) throw new Error("no program");
  const application = { id: "app", path: "applications/a.md", data: applicationTo(program).fields };
  const met = (expires: string) =>
    requirementsOf(
      application,
      [
        note("p", { type: "IdDocument", kind: "passport", expires }),
        note("t", { type: "Document", kind: "transcript" }),
        note("c", { type: "Document", kind: "certificate" }),
      ],
      NOW,
    ).flatMap(({ need, status }) => (status === "met" ? [need] : []));
  expect(met("2027-08-14")).toEqual(["ID card or passport, valid when it closes", "Transcript"]);
  expect(met("2027-02-01")).toEqual(["Transcript"]);
});
