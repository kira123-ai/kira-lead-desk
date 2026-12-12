import { createFileRoute } from "@tanstack/react-router";
import { AccessGate } from "@/components/access";
import { Desk } from "@/components/desk";

export const Route = createFileRoute("/")({
  component: () => (
    <AccessGate>
      <Desk />
    </AccessGate>
  ),
});

