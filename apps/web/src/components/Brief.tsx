import { Link, useNavigate } from "@tanstack/react-router";
import { useEffect, useEffectEvent, useMemo, useRef, useState } from "react";
import type { PointerEvent } from "react";

import { aiName } from "../brief.ts";
import { calm } from "../motion.ts";
import type { Naming } from "../naming.ts";
import type { Ai } from "../offer.ts";
import { isNew } from "../place.ts";
import { Mark } from "./Mark.tsx";
import { plural } from "./Rows.tsx";

/** Someone has gone somewhere by holding the disc, and so needn't be told they can. */
const HELD = "kipi:held-dots";
/** They have been shown how. */
const SHOWN = "kipi:shown-dots";
const isKept = (key: string) => {
  try {
    return localStorage.getItem(key) !== null;
  } catch {
    return false;
  }
};
const keep = (key: string) => {
  try {
    localStorage.setItem(key, "1");
  } catch {
    // Told again next time.
  }
};

/** A tick under the finger, on the phones that have one. */
const tick = () => {
  if ("vibrate" in navigator) navigator.vibrate(8);
};

/** What an AI did with these notes, or what it could. Nothing is claimed until it's known. */
function Said({
  count,
  lit,
  fresh,
  by,
  connected,
  picked,
}: {
  readonly count: number;
  readonly lit: number;
  /** How many of those it used are new this week. */
  readonly fresh: number;
  readonly by: ReadonlyArray<string>;
  readonly connected: boolean | undefined;
  /** They are the notes of the name under the finger, which its own row says. */
  readonly picked: boolean;
}) {
  const notes = plural(count, "note", "notes");
  if (lit > 0 && picked)
    return (
      <>
        {aiName(by)} used{" "}
        <b>{lit === count ? (count === 1 ? "it" : `all ${count}`) : `${lit} of these ${count}`}</b> this week
      </>
    );
  if (lit > 0)
    return (
      <>
        {aiName(by)} used{" "}
        <Link to="/" search={{ week: "used" }}>
          <b>{lit === count ? `all ${notes}` : `${lit} of your ${notes}`}</b>
        </Link>{" "}
        this week
        {fresh > 0 && fresh < lit && (
          <>
            ,{" "}
            <Link to="/" search={{ week: "new" }}>
              {fresh} of them new
            </Link>
          </>
        )}
      </>
    );
  if (!picked && connected === false) return <>{notes}. The ones your AI uses will have a dot.</>;
  return <>{picked ? notes : `${notes} in your record`}</>;
}

const HOLD_MS = 170;
const STRAY = 10;

/**
 * Kipi's mark, its large dot amber when an AI used the notes spoken of. Held, it opens the names under the finger that
 * holds it, and letting go on one goes there. A tap or a key opens them to be pressed.
 */
function Disc({
  used,
  open,
  onOpen,
  onClose,
  onSlide,
  onLetGo,
}: {
  readonly used: boolean;
  readonly open: boolean;
  readonly onOpen: (held: boolean) => void;
  readonly onClose: () => void;
  readonly onSlide: (y: number) => void;
  readonly onLetGo: (y: number) => void;
}) {
  const press = useRef<{ x: number; y: number; held: boolean; timer: ReturnType<typeof setTimeout> }>(
    undefined,
  );
  // Letting go is followed by a click, which isn't a tap.
  const letGo = useRef(false);
  useEffect(() => () => clearTimeout(press.current?.timer), []);
  const hold = () => {
    if (!press.current || press.current.held) return;
    clearTimeout(press.current.timer);
    press.current.held = true;
    onOpen(true);
  };
  const end = () => {
    const held = press.current?.held ?? false;
    clearTimeout(press.current?.timer);
    press.current = undefined;
    return held;
  };
  return (
    <button
      type="button"
      className="brief-map"
      data-usage="home-map"
      aria-label="Your notes. Go to a name"
      data-used={used || undefined}
      aria-expanded={open}
      onClick={() => {
        if (letGo.current) letGo.current = false;
        else if (open) onClose();
        else onOpen(false);
      }}
      onContextMenu={(event) => event.preventDefault()}
      onPointerDown={(event: PointerEvent<HTMLButtonElement>) => {
        letGo.current = false;
        if (!event.isPrimary || event.button !== 0) return;
        event.currentTarget.setPointerCapture(event.pointerId);
        press.current = { x: event.clientX, y: event.clientY, held: false, timer: setTimeout(hold, HOLD_MS) };
      }}
      onPointerMove={(event) => {
        const from = press.current;
        if (!from || !event.isPrimary) return;
        if (!from.held && Math.hypot(event.clientX - from.x, event.clientY - from.y) < STRAY) return;
        hold();
        onSlide(event.clientY);
      }}
      onPointerUp={(event) => {
        if (!event.isPrimary || !end()) return;
        letGo.current = true;
        onLetGo(event.clientY);
      }}
      onPointerCancel={(event) => {
        if (event.isPrimary && end()) onClose();
      }}
    >
      <Mark />
    </button>
  );
}

const STOPS = ["pointerdown", "keydown", "wheel", "scroll", "visibilitychange"] as const;
const SHOW_AFTER_MS = 1200;

/** Resolves false if it was stopped first. */
const pause = (ms: number, { signal }: AbortController) =>
  new Promise<boolean>((resolve) => {
    if (signal.aborted) {
      resolve(false);
      return;
    }
    const timer = setTimeout(() => resolve(true), ms);
    signal.addEventListener("abort", () => {
      clearTimeout(timer);
      resolve(false);
    });
  });

/** As many names as a finger can pick between. */
const NAMES = 9;
/** The last line under the finger: every other name. */
const ALL = "";

/** Kipi's mark and what an AI did with the notes. On a phone it's also the way to any name, held or pressed. */
export function Brief({
  naming,
  now,
  ai,
  phone,
}: {
  readonly naming: Naming;
  readonly now: number;
  readonly ai: Ai;
  readonly phone: boolean;
}) {
  const navigate = useNavigate();
  /** Where the names start, just under what is said, and whether a finger is still down on them. */
  const [open, setOpen] = useState<{ readonly top: number; readonly held: boolean }>();
  const [picked, setPicked] = useState<string>();
  const [told, setTold] = useState(() => isKept(HELD));
  const said = useRef<HTMLParagraphElement>(null);
  const list = useRef<HTMLDivElement>(null);
  /** A finger that isn't theirs is showing them how. */
  const [showing, setShowing] = useState(false);
  const finger = useRef<HTMLDivElement>(null);

  const { notes, names } = naming;
  const rows = useMemo(
    () => [
      ...names.slice(0, NAMES).map(({ name, ids }) => ({ name, count: ids.length })),
      ...(names.length > NAMES ? [{ name: ALL, count: names.length }] : []),
    ],
    [names],
  );
  const mine = useMemo(() => {
    const name = picked === undefined ? undefined : naming.by.get(picked);
    const ids = new Set(name?.ids);
    return name && notes.filter(({ id }) => ids.has(id));
  }, [naming, notes, picked]);
  const lit = (mine ?? notes).filter(({ used }) => used > 0);
  const goTo = (name: string) => navigate({ to: "/", search: name === ALL ? { view: "names" } : { name } });

  const close = () => {
    setOpen(undefined);
    setPicked(undefined);
  };
  /** Only how far down the finger is counts, so it can slide beside the words and not over them. */
  const nameAt = (y: number) => {
    const at = [...(list.current?.children ?? [])].findIndex((row) => {
      const { top, bottom } = row.getBoundingClientRect();
      return y >= top && y < bottom;
    });
    return rows[at]?.name;
  };

  const openAt = (held: boolean) => setOpen({ top: said.current?.getBoundingClientRect().bottom ?? 0, held });
  const slideTo = (y: number) => {
    const next = nameAt(y);
    if (next !== picked) setPicked(next);
    return next !== picked && next !== undefined;
  };

  const showOpen = useEffectEvent(() => openAt(true));
  const showSlide = useEffectEvent((y: number) => slideTo(y));
  const many = phone && rows.length > 1;
  // Once, and only to someone who is looking at it and doing nothing else. Anything they do ends it.
  useEffect(() => {
    if (!many || isKept(SHOWN) || calm()) return;
    const stop = new AbortController();
    const end = () => stop.abort();
    for (const type of STOPS) document.addEventListener(type, end, { capture: true, passive: true });
    let began = false;
    const show = async () => {
      if (!(await pause(SHOW_AFTER_MS, stop))) return;
      if (document.hidden || scrollY > 0 || document.querySelector("dialog[open], [role=dialog]")) return;
      keep(SHOWN);
      began = true;
      setShowing(true);
      if (!(await pause(50, stop))) return;
      const dot = finger.current;
      const disc = dot?.parentElement?.querySelector(".brief-map")?.getBoundingClientRect();
      if (!dot || !disc) return;
      const x = disc.left + disc.width / 2;
      const start = disc.top + disc.height / 2;
      const move = async (from: number, to: number, duration: number) => {
        const slide = dot.animate(
          [{ transform: `translate(${x}px, ${from}px)` }, { transform: `translate(${x}px, ${to}px)` }],
          { duration, easing: "ease-in-out", fill: "forwards" },
        );
        while (slide.playState === "running") {
          if (!(await pause(16, stop))) return false;
          const { top, height } = dot.getBoundingClientRect();
          showSlide(top + height / 2);
        }
        return pause(500, stop);
      };
      // It lands, holds, goes down to the third name or the last, and comes back to leave them where they were.
      dot.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 300 });
      if (!(await move(start, start, 300))) return;
      showOpen();
      if (!(await pause(400, stop))) return;
      const drawn = document.querySelectorAll(".brief-names a");
      const row = drawn[Math.min(2, drawn.length - 1)]?.getBoundingClientRect();
      if (!row || !(await move(start, row.top + row.height / 2, 1100))) return;
      await move(row.top + row.height / 2, start, 700);
    };
    void show().finally(() => {
      if (!began) return;
      setShowing(false);
      setOpen(undefined);
      setPicked(undefined);
    });
    return () => {
      end();
      for (const type of STOPS) document.removeEventListener(type, end, { capture: true });
    };
  }, [many]);

  useEffect(() => {
    if (!open) return;
    const away = ({ target }: MouseEvent) => {
      if (target instanceof Element && target.closest(".brief-map, .brief-names a")) return;
      setOpen(undefined);
      setPicked(undefined);
    };
    const escape = ({ key }: KeyboardEvent) => {
      if (key !== "Escape") return;
      setOpen(undefined);
      setPicked(undefined);
    };
    document.addEventListener("click", away);
    document.addEventListener("keydown", escape);
    return () => {
      document.removeEventListener("click", away);
      document.removeEventListener("keydown", escape);
    };
  }, [open]);

  return (
    <div className="brief">
      {many ? (
        <Disc
          used={lit.length > 0}
          open={open !== undefined && !showing}
          onOpen={(held) => {
            openAt(held);
            if (held) tick();
          }}
          onClose={close}
          onSlide={(y) => {
            if (slideTo(y)) tick();
          }}
          onLetGo={(y) => {
            const name = nameAt(y);
            close();
            if (name === undefined) return;
            keep(HELD);
            setTold(true);
            void goTo(name);
          }}
        />
      ) : (
        <Circle used={lit.length > 0} />
      )}
      {open && (
        <nav
          className="brief-names"
          aria-label="Names"
          inert={showing}
          style={{ top: open.top, "--names": rows.length }}
        >
          <div ref={list}>
            {rows.map(({ name, count }) => (
              <Link
                key={name}
                to="/"
                search={name === ALL ? { view: "names" } : { name }}
                data-picked={name === picked || undefined}
                onFocus={() => setPicked(name)}
              >
                <i>{name === ALL ? "Every name" : name}</i> <span>{count}</span>
              </Link>
            ))}
          </div>
        </nav>
      )}
      <p ref={said} className="brief-said">
        <span>
          <span>
            {open?.held && picked === undefined ? (
              "Slide down to a name"
            ) : (
              <Said
                count={(mine ?? notes).length}
                lit={lit.length}
                fresh={lit.filter((note) => isNew(note, now)).length}
                by={ai?.used?.by ?? []}
                connected={ai?.connected}
                picked={mine !== undefined}
              />
            )}
          </span>
          {many && (!told || showing) && (
            <small>
              {showing
                ? "Hold, slide, then let go"
                : open?.held
                  ? picked === undefined
                    ? "Let go here to stay"
                    : "Let go to open"
                  : "Hold the circle to go to a name"}
            </small>
          )}
        </span>
      </p>
      {showing && <div ref={finger} className="brief-finger" aria-hidden />}
    </div>
  );
}

/** The mark where there is nothing to hold it for. */
export const Circle = ({ used }: { readonly used: boolean }) => (
  <div className="brief-map" data-used={used || undefined}>
    <Mark />
  </div>
);
