import { createFileRoute } from "@tanstack/react-router";

import { NewNote } from "../components/NewNote.tsx";
import { TypeIn } from "../components/TypeIn.tsx";

export const Route = createFileRoute("/new")({
  validateSearch: (search): { kind?: string } =>
    typeof search["kind"] === "string" ? { kind: search["kind"] } : {},
  component: function New() {
    const { kind } = Route.useSearch();
    return kind === undefined ? <NewNote /> : <TypeIn />;
  },
});
