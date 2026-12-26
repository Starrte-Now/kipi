import { createFileRoute } from "@tanstack/react-router";

import { DeleteAccount } from "../components/DeleteAccount.tsx";

export const Route = createFileRoute("/delete-account")({
  component: DeleteAccount,
});
