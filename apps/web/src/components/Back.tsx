import { str } from "@kipi/core";
import { ArrowLeft } from "@phosphor-icons/react";
import { Link, useLocation, useRouter } from "@tanstack/react-router";

import { plainLine } from "../names.ts";
import { titleOf } from "../place.ts";
import { fieldsIn, useRecord } from "../record.ts";
import { beforeThis } from "../trail.ts";

const PAGES: Readonly<Record<string, string>> = {
  "/today": "Needs you",
  "/files": "Files",
  "/diary": "Diary",
  "/secrets": "Passwords and IDs",
  "/settings": "Settings",
  "/deleted": "Recently deleted",
};

/** The page before this one, by its name. */
export function useBefore(ai = "Your AI") {
  const { client } = useRecord();
  const key = useLocation({ select: ({ state }) => state.__TSR_key });
  const before = beforeThis(key);
  if (!before) return undefined;
  const { pathname, place } = before;
  const noteId = /^\/n\/([^/]+)$/.exec(pathname)?.[1];
  const raw = noteId === undefined ? undefined : client?.working(noteId);
  const note =
    client && noteId !== undefined && raw !== undefined ? fieldsIn(client, noteId, raw) : undefined;
  const label = place
    ? place.q === undefined
      ? titleOf(place, ai)
      : `Find “${place.q.trim()}”`
    : noteId === undefined
      ? PAGES[pathname.replace(/\/$/, "")]
      : plainLine(str(note?.["title"]) ?? "The note before");
  return label === undefined ? undefined : { label, place, pathname };
}

/** The way back, named for where it goes: to the page someone came from as they left it, or else to Home. */
export function Back({ ai }: { readonly ai?: string }) {
  const router = useRouter();
  const before = useBefore(ai);
  return (
    <Link
      to={before?.pathname ?? "/"}
      search={{ ...before?.place }}
      className="back"
      data-back
      onClick={(event) => {
        if (!before || event.metaKey || event.ctrlKey || event.shiftKey) return;
        event.preventDefault();
        router.history.back();
      }}
    >
      <ArrowLeft size={16} weight="bold" aria-hidden />
      <span>{before?.label ?? "Home"}</span>
    </Link>
  );
}
