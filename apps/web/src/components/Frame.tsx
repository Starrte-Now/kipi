import { MagnifyingGlass, Plus } from "@phosphor-icons/react";
import type { Icon } from "@phosphor-icons/react";

import { PHONE_PLACES, PLACES } from "../places.ts";
import { PageLoading } from "./Loading.tsx";
import { Mark } from "./Mark.tsx";

const Place = ({
  place: { to, label, icon: Glyph },
}: {
  readonly place: (typeof PLACES)[number] & { readonly icon?: Icon };
}) => (
  <a href={to} className={to === "/today" ? "needs-place" : undefined}>
    {Glyph && <Glyph size={23} aria-hidden />}
    {label}
  </a>
);

/**
 * The app as it looks before any of it runs. The build writes this into index.html (routes/__root.tsx), so the bar and a
 * page on its way are the first thing painted, and the app then comes up in the same place. It can't know the address,
 * so no place in the bar is lit. Its links are plain ones, so a press before the app is up still goes there.
 */
export function Frame() {
  return (
    <div className="app frame">
      <header className="bar">
        <a href="/" className="home" aria-label="Home">
          <Mark />
        </a>
        <nav aria-label="Main">
          {PLACES.map((place) => (
            <Place key={place.to} place={place} />
          ))}
        </nav>
        <div className="bar-end">
          <a href="/#find" className="find">
            Find
          </a>
          <span className="account" />
          <a href="/new" className="new-note">
            New note
          </a>
        </div>
      </header>
      <main className="main">
        <PageLoading />
      </main>
      <nav className="tabs" aria-label="Main, at the bottom">
        <div>
          {PHONE_PLACES.map((place) =>
            place !== "new" ? (
              <Place key={place.to} place={place} />
            ) : (
              <a key="new" href="/new" className="write" aria-label="New note">
                <Plus size={23} weight="bold" aria-hidden />
                New
              </a>
            ),
          )}
        </div>
        <a href="/#find" className="seek" aria-label="Find">
          <MagnifyingGlass size={25} weight="bold" aria-hidden />
        </a>
      </nav>
    </div>
  );
}
