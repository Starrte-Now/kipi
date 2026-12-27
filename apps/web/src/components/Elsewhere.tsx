import { Link } from "@tanstack/react-router";
import { useEffect, useState } from "react";

import { ask, jsonPost } from "../ask.ts";
import { useCompanies } from "../companies.ts";
import { foundOf } from "../decode.ts";
import type { FileHit } from "../decode.ts";
import { useLoad } from "../load.ts";
import { useRecord } from "../record.ts";
import { setTheme, useTheme } from "../theme.ts";
import { toast } from "../toast.tsx";
import { unlock, useUnlocked } from "../unlock.ts";
import { fileLabel } from "./Files.tsx";

const PAGES = [
  { to: "/", label: "Home" },
  { to: "/today", label: "Needs you" },
  { to: "/files", label: "Files" },
  { to: "/diary", label: "Diary" },
  { to: "/secrets", label: "Passwords and IDs" },
  { to: "/lock", label: "Add a passport or ID" },
  { to: "/settings", label: "Settings" },
  { to: "/deleted", label: "Recently deleted" },
  { to: "/backup", label: "Backup" },
  { to: "/emails", label: "Emails" },
  { to: "/companies/new", label: "Start a company" },
] as const satisfies ReadonlyArray<{ to: string; label: string }>;
const THEME = "Switch background black cream white dark light theme";
const KEYS = "Keyboard shortcuts hotkeys";

const TYPING_MS = 180;
const FROM = 2;

/** What someone has stopped typing: each letter on the way there isn't searched for. */
function useSettled(text: string): string {
  const [settled, setSettled] = useState(text);
  useEffect(() => {
    const timer = setTimeout(() => setSettled(text), TYPING_MS);
    return () => clearTimeout(timer);
  }, [text]);
  return settled;
}

const Crop = ({ before, said, after }: FileHit["line"]) => (
  <span className="entry">
    {before}
    <mark>{said}</mark>
    {after}
  </span>
);

/** What isn't a note and says what was typed: a page inside a file, a company, or one of Kipi's own pages. */
export function Elsewhere({ asked: typed, onKeys }: { readonly asked: string; readonly onKeys: () => void }) {
  const { files, status } = useRecord();
  const theme = useTheme();
  const companies = useCompanies(status === "live")?.companies ?? [];
  const asked = useSettled(typed.trim());
  const searched = asked.length >= FROM && status === "live" ? asked : undefined;
  const unlocked = useUnlocked();
  // What these say is searched only once a passkey opens them. Until then the list offers to.
  const locked = unlocked
    ? 0
    : files.filter((file) => file.class === "unclassified" && file.text === "searched").length;
  const answer = useLoad(
    searched === undefined ? undefined : `${searched}:${String(unlocked)}`,
    (signal) => ask("/api/files/find", { ...jsonPost({ text: searched }), signal }, foundOf),
    // The last answer stays until the next one is here, so the list doesn't empty on every letter.
    searched === undefined ? undefined : "found",
  );
  const says = (label: string) =>
    typed
      .trim()
      .toLowerCase()
      .split(/\s+/)
      .every((word) => label.toLowerCase().includes(word));
  const hits =
    searched !== undefined && answer?.kind === "ok"
      ? answer.value.found.flatMap((hit) => {
          const file = files.find(({ sha256 }) => sha256 === hit.sha256);
          return file ? [{ hit, file }] : [];
        })
      : [];
  const theirs = companies.filter(({ name }) => says(`${name} company`));
  const pages = typed.trim().length < FROM ? [] : PAGES.filter(({ label }) => says(label));
  const themes = typed.trim().length >= FROM && says(THEME);
  const keys = typed.trim().length >= FROM && says(KEYS);
  return (
    <>
      {(hits.length > 0 || (searched !== undefined && locked > 0)) && (
        <section aria-label="Inside your files">
          <h2>Inside your files</h2>
          <ol className="ledger">
            {hits.map(({ hit, file }) => (
              <li key={`${hit.sha256} ${hit.page}`}>
                <Link
                  to="/files/$fileId"
                  params={{ fileId: file.sha256 }}
                  state={{ asked: { text: asked, page: hit.page } }}
                  data-line
                >
                  <small>Page {hit.page}</small>
                  <span className="entry">
                    <b>{fileLabel(file)}</b> <Crop {...hit.line} />
                  </span>
                </Link>
              </li>
            ))}
            {searched !== undefined && locked > 0 && (
              <li>
                <button
                  type="button"
                  className="row-act"
                  data-line
                  onClick={() =>
                    void unlock().catch((cause: unknown) =>
                      toast.error(cause instanceof Error ? cause.message : "The passkey check failed."),
                    )
                  }
                >
                  <small>Passkey</small>
                  <b>{locked === 1 ? "Search 1 private file too" : `Search ${locked} private files too`}</b>
                </button>
              </li>
            )}
          </ol>
        </section>
      )}
      {theirs.length + pages.length > 0 || themes || keys ? (
        <section aria-label="In Kipi">
          <h2>In Kipi</h2>
          <ol className="ledger">
            {theirs.map(({ id, name }) => (
              <li key={id}>
                <Link to="/c/$companyId" params={{ companyId: id }} data-line>
                  <small>Company</small>
                  <b>{name}</b>
                </Link>
              </li>
            ))}
            {pages.map(({ to, label }) => (
              <li key={to}>
                <Link to={to} search={{}} data-line>
                  <small>Page</small>
                  <b>{label}</b>
                </Link>
              </li>
            ))}
            {keys && (
              <li>
                <button type="button" className="row-act" data-line onClick={onKeys}>
                  <small>Help</small>
                  <b>Keyboard shortcuts</b>
                </button>
              </li>
            )}
            {themes && (
              <li>
                <button
                  type="button"
                  className="row-act"
                  data-line
                  onClick={() => setTheme(theme === "white" ? "black" : "white")}
                >
                  <small>Look</small>
                  <b>{theme === "white" ? "Use the black background" : "Use the cream background"}</b>
                </button>
              </li>
            )}
          </ol>
        </section>
      ) : null}
    </>
  );
}
