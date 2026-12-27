import { useSearch } from "@tanstack/react-router";
import { use } from "react";
import type { ReactNode } from "react";

import { aiName } from "../brief.ts";
import { OpenKeys } from "../finding.ts";
import { useMedia } from "../media.ts";
import { PHONE } from "../motion.ts";
import { useAi } from "../offer.ts";
import { isPart, placeIn, titleOf } from "../place.ts";
import { fieldsIn, notesOf, useRecord } from "../record.ts";
import { overviewOf } from "../review.ts";
import { useHome } from "../told.ts";
import { yearsOf } from "../years.ts";
import { Back } from "./Back.tsx";
import { Files } from "./Files.tsx";
import { Ask, HomePage } from "./Home.tsx";
import { PageLoading } from "./Loading.tsx";
import { Names } from "./Names.tsx";
import { FirstNeed } from "./NeedsYou.tsx";
import { plural } from "./Rows.tsx";
import { Timeline } from "./Timeline.tsx";
import { Tree } from "./Tree.tsx";
import { Welcome } from "./Welcome.tsx";
import { YearPages } from "./YearPages.tsx";

/** What disagrees, if anything does. That much is left to check is no news. */
function trouble({ wrong, conflict }: ReturnType<typeof overviewOf>["counts"]) {
  if (wrong > 0) return plural(wrong, "value looks wrong", "values look wrong");
  if (conflict > 0) return `${plural(conflict, "note disagrees", "notes disagree")} with another`;
  return undefined;
}

/** The record laid out another way, one step in from Home. */
const Inside = ({
  title,
  wide = false,
  children,
}: {
  readonly title: string;
  /** The years need all the width there is. */
  readonly wide?: boolean;
  readonly children: ReactNode;
}) => (
  <section className="overview" data-wide={wide || undefined}>
    <Back />
    <header className="record-head">
      <h1>{title}</h1>
    </header>
    {children}
  </section>
);

export function Overview() {
  const { client, manifest, status, schemaLoaded, proposals, files } = useRecord();
  const place = placeIn(useSearch({ strict: false }));
  const phone = useMedia(PHONE);
  // Asked once, for every part of the page that goes by it.
  const ai = useAi();
  const home = useHome(ai);
  const keys = use(OpenKeys);
  if (!client)
    return status === "loading" ? (
      <PageLoading label="Loading your record" />
    ) : (
      <p className="empty">No record yet.</p>
    );
  // Not the items: a record whose only note is being deleted has none, and is no less here.
  if (client.state.remote.size === 0 && status !== "live") return <PageLoading label="Loading your record" />;
  if (place.view === "folders")
    return (
      <Inside title={titleOf(place, "")}>
        <Tree notes={notesOf(client)} files={files} />
        <Files files={files} />
      </Inside>
    );
  if (place.view === "names") return <Names home={home} ai={aiName(ai?.used?.by ?? [])} />;
  const { items, counts } = overviewOf(client, manifest, home.now, proposals);
  const years = yearsOf(
    items,
    (noteId) => {
      const raw = client.working(noteId);
      return raw === undefined ? undefined : fieldsIn(client, noteId, raw);
    },
    home.now,
  );
  if (place.view === "timeline" && years)
    return (
      <Inside title={titleOf(place, "")} wide>
        {phone ? <YearPages years={years} /> : <Timeline years={years} />}
      </Inside>
    );
  // With the line down, a record whose only note is on its way out hasn't gone back to being new.
  if (items.length === 0 && status === "live" && place.q === undefined && !isPart(place))
    return (
      <section className="overview home" data-new>
        <FirstNeed />
        <Ask place={place} hint="What do you need?" onKeep={() => undefined} />
        <Welcome />
      </section>
    );
  return (
    <HomePage
      place={place}
      home={home}
      ai={ai}
      phone={phone}
      dated={years !== undefined}
      off={status === "live" && schemaLoaded ? trouble(counts) : undefined}
      onKeys={keys}
    />
  );
}
