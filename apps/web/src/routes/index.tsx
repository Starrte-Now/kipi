import { createFileRoute } from "@tanstack/react-router";

import { Overview } from "../components/Overview.tsx";
import { placeIn } from "../place.ts";

export const Route = createFileRoute("/")({
  validateSearch: placeIn,
  component: Overview,
});
