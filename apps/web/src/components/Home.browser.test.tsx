import { expect, it, onTestFinished, vi } from "vite-plus/test";
import { page } from "vite-plus/test/browser";

import "../styles.css";
import "../look.css";
import { render } from "../../test/render.tsx";
import type { Carried } from "../asking.ts";
import { Slips } from "./Slips.tsx";

const hand = (id: string, label: string, day?: string): Carried => {
  const detail = {
    field: label.toLowerCase(),
    label,
    value: day ?? "8.0",
    words: false,
    ...(day && { day }),
  };
  return {
    note: { id, title: `About ${label}`, text: "", details: [detail], made: 0, used: 0, replaced: false },
    detail,
  };
};
const NOW = Date.UTC(2026, 11, 26);
const slips = (hands: ReadonlyArray<Carried>, waiting = (_id: string, _field: string) => false) => (
  <Slips hands={hands} now={NOW} waiting={waiting} />
);

it("starts a phone's slips at the first, though the scores come in after the date", async () => {
  await page.viewport(390, 844);
  const ends = hand("c", "Ends", "2027-01-31");
  await using screen = await render(slips([ends]));
  const row = screen.getByRole("list", { name: "Ready to copy" });
  await expect.element(row).toBeVisible();
  await expect.element(row.getByText("31 Jan", { exact: true })).toBeVisible();
  await screen.rerender(slips([hand("a", "IELTS"), hand("b", "CGPA"), ends]));
  await expect.element(screen.getByText("CGPA", { exact: true })).toBeInTheDocument();
  expect(row.element().scrollWidth).toBeGreaterThan(row.element().clientWidth);
  expect(row.element().scrollLeft).toBe(0);
});

it("copies a detail, and lets nobody carry off one an answer is owed about", async () => {
  await page.viewport(1200, 844);
  const copied = vi.spyOn(navigator.clipboard, "writeText").mockResolvedValue();
  onTestFinished(() => copied.mockRestore());
  await using screen = await render(
    slips([hand("a", "Room"), hand("b", "Seat")], (id, field) => id === "a" && field === "room"),
  );
  await expect.element(screen.getByRole("link", { name: "Check" })).toHaveAttribute("href", "/today");
  await screen.getByRole("button", { name: "Copy Seat, 8.0, from About Seat" }).click();
  expect(copied.mock.calls).toEqual([["8.0"]]);
  await expect.element(screen.getByRole("button", { name: /^Copy Room/ })).not.toBeInTheDocument();
});
