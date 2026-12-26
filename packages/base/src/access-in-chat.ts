import { inputRequired, inputResponse } from "@modelcontextprotocol/server";

import { canShow } from "./chat.ts";
import type { ChatCall, Run } from "./chat.ts";
import { shutIn } from "./waiting.ts";

const KEY = "access";

/**
 * Runs a call that answers from the record. When the person hasn't yet chosen what this agent sees, their client shows
 * them where, inside the call, and sends it again once they continue. They're asked once: left alone, the answer says
 * the agent sees nothing yet.
 */
export async function openedInChat(call: ChatCall, run: Run) {
  const answer = await run(call.name, call.args);
  const link = shutIn(answer);
  const asked = inputResponse(call.ctx.mcpReq.inputResponses, KEY).kind === "elicit";
  if (link === undefined || asked || !canShow("url", call)) return { answer };
  const request = inputRequired.elicitUrl({
    url: link,
    message:
      "Choose what this AI may see in Kipi. It sees nothing until you do. Then continue here, and it answers from what you chose.",
  });
  return { tell: inputRequired({ inputRequests: { [KEY]: request } }) };
}
