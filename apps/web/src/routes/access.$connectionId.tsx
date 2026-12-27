import { createFileRoute } from "@tanstack/react-router";

import { Access } from "../components/Access.tsx";

export const Route = createFileRoute("/access/$connectionId")({
  component: function AccessRoute() {
    const { connectionId } = Route.useParams();
    return <Access key={connectionId} connectionId={connectionId} />;
  },
});
