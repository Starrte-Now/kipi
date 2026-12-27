import { PHONE_PLACES, PLACES } from "../places.ts";
import { PageLoading } from "./Loading.tsx";
import { Mark } from "./Mark.tsx";

const Place = ({ place: { to, label } }: { readonly place: (typeof PLACES)[number] }) => (
  <a href={to} className={to === "/today" ? "needs-place" : undefined}>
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
        {PHONE_PLACES.map((place) => (
          <Place key={place.to} place={place} />
        ))}
        <a href="/#find">Find</a>
        <a href="/new" className="new-note" aria-label="New note">
          New
        </a>
      </nav>
    </div>
  );
}
