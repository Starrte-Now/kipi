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
        await page.getByRole("heading", { name: /^What may .* see\?$/ }).waitFor();
        await page.getByText("It sees nothing until you choose.").waitFor();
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
    {
      name: "one passkey lets it see her work and not her grades, and the same question is answered",
      run: async (page, { agent }) => {
        const again = await agent.callInChat("ask", { ...ASK, question: "Where was I a tutor?" });
        if (again.asks === undefined) throw new Error("the chat wasn't asked");
        await page.goto(again.asks);
        await page.getByRole("button", { name: "Allow with your passkey" }).click();
        await page.getByText("Go back to your chat and continue.", { exact: false }).waitFor();
        // Search learns of a note a little later on a deployed stage, so what it sees is asked for by type.
        const answer = await said(agent, "ask", ASK);
        if (answer.includes("noAccess")) throw new Error("it still sees nothing after she allowed it");
        const roles = await said(agent, "query", { type: "Role" });
        if (!roles.includes("Westbridge")) throw new Error(`her work isn't there: ${roles.slice(0, 300)}`);
        const scores = await said(agent, "query", { type: "TestScore" });
        if (scores.includes("IELTS")) throw new Error("her scores were shown without her choosing it");
      },
    },
  ],
} satisfies Scenario;
