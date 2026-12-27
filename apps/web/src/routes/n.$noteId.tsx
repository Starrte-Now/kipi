import { createFileRoute } from "@tanstack/react-router";

import { NotePage } from "../components/NotePage.tsx";

export const Route = createFileRoute("/n/$noteId")({
  component: function Note() {
    const { noteId } = Route.useParams();
    return <NotePage noteId={noteId} />;
  },
});
