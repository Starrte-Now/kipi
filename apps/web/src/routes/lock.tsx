import { LOCKED_KINDS } from "@kipi/core";
import type { LockedKind } from "@kipi/core";
import { createFileRoute } from "@tanstack/react-router";

import { AddLocked } from "../components/AddLocked.tsx";

export const Route = createFileRoute("/lock")({
  validateSearch: (search): { kind?: LockedKind } => {
    const kind = LOCKED_KINDS.find((one) => one === search["kind"]);
    return kind ? { kind } : {};
  },
  component: function Add() {
    const { kind = "passport" } = Route.useSearch();
    return <AddLocked kind={kind} />;
  },
});
