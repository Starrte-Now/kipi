import type { Agent } from "./agent.ts";
import type { Scenario } from "./scenario.ts";

const ROLE = {
  type: "Role",
  fields: { title: "Tutor at Westbridge", org: "Westbridge University", start: "2026-01" },
};
const ASK = { mode: "context", question: "What have I worked on?" };

const said = async (agent: Agent, tool: string, args: Parameters<Agent["call"]>[1]) =>
  JSON.stringify(await agent.call(tool, args));

export default {
  agent: { notes: "none" },
  steps: [
    {
      name: "a new AI's first question opens where she chooses what it sees, not an empty answer",
      run: async (page, { agent }) => {
        const first = await agent.callInChat("ask", ASK);
        if (first.asks === undefined) throw new Error(`the chat wasn't asked: ${JSON.stringify(first)}`);
        await page.goto(first.asks);
        await page.getByText("no notes yet").first().waitFor();
        const plain = await said(agent, "ask", ASK);
        if (!plain.includes("noAccess")) throw new Error(`an older client got ${plain.slice(0, 200)}`);
      },
    },
    {
      name: "it can suggest a note from the first minute, and she accepts it",
      run: async (page, { agent }) => {
        const made = await said(agent, "create", ROLE);
        if (!made.includes('"proposed"')) throw new Error(`the note wasn't suggested: ${made.slice(0, 300)}`);
        await page.goto(new URL("/today", page.url()).href);
        await page.getByText("Tutor at Westbridge").first().waitFor();
        await page
          .getByRole("button", { name: /^Accept/ })
          .first()
          .click();
        await page.waitForFunction(
          `fetch("/api/notes").then((r) => r.text()).then((notes) => notes.includes("Tutor at Westbridge"))`,
        );
        const still = await said(agent, "ask", ASK);
        if (!still.includes("noAccess")) throw new Error("accepting a note let it read the record");
      },
    },
  ],
} satisfies Scenario;
