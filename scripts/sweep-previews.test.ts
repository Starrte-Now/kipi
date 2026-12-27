import { describe, expect, it } from "vite-plus/test";

import { leftOver, previews } from "./sweep-previews.ts";

describe("sweeping previews", () => {
  it("finds only PR previews, never prod or a personal stage", () => {
    const listing = [
      "[15:01:01.378] INFO: Cloudflare: using environment variables (CLOUDFLARE_ACCOUNT_ID).",
      "kipi/dev_sam/",
      "kipi/live_pr-7/",
      "kipi/pr-352/",
      "kipi/pr-500/",
      "kipi/pr-9-mine/",
      "kipi/prod/",
      "",
    ].join("\n");
    expect(previews(listing)).toEqual([352, 500]);
  });

  it("takes a stage only when its PR closed over an hour ago", () => {
    const now = Date.parse("2026-12-27T12:00:00Z");
    expect(leftOver({ state: "CLOSED", closedAt: "2026-12-27T10:59:00Z" }, now)).toBe(true);
    expect(leftOver({ state: "MERGED", closedAt: "2026-12-27T10:59:00Z" }, now)).toBe(true);
    expect(leftOver({ state: "MERGED", closedAt: "2026-12-27T11:30:00Z" }, now)).toBe(false);
    expect(leftOver({ state: "OPEN", closedAt: null }, now)).toBe(false);
  });
});
