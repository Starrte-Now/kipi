import { createFileRoute } from "@tanstack/react-router";

import { StartProgram } from "../components/StartProgram.tsx";

export const Route = createFileRoute("/start/$programId")({
  component: function Start() {
    const { programId } = Route.useParams();
    return <StartProgram key={programId} programId={programId} />;
  },
});
