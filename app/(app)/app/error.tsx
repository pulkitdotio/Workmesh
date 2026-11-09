"use client";
import { Button, LinkButton } from "@/components/workspace/ui";
export default function AppError({ reset }: { reset: () => void }) {
  return (
    <div className="aw-gate aw-stack">
      <h1>This view could not be loaded</h1>
      <p>
        Try loading it again, or choose a workspace. Unconfirmed actions were
        not replayed.
      </p>
      <div className="aw-inline-actions">
        <Button onClick={reset}>Reload view</Button>
        <LinkButton href="/app">Choose workspace</LinkButton>
      </div>
    </div>
  );
}
