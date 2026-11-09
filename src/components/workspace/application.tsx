"use client";
import { WorkspaceBoundary, useWorkspace } from "./shell";
import {
  AccountView,
  ProjectIndex,
  ProjectRead,
  WorkspaceOverview,
} from "./basic-views";
import { LinkButton, PageHeading } from "./ui";

export function WorkspaceApplication({
  workspaceId,
  segments,
}: {
  workspaceId: string;
  segments: string[];
}) {
  return (
    <WorkspaceBoundary workspaceId={workspaceId}>
      <CurrentScreen segments={segments} />
    </WorkspaceBoundary>
  );
}
function CurrentScreen({ segments }: { segments: string[] }) {
  const { base } = useWorkspace();
  if (!segments.length) return <WorkspaceOverview />;
  if (segments[0] === "account" && segments.length === 1)
    return <AccountView />;
  if (segments[0] === "projects" && segments.length === 1)
    return <ProjectIndex />;
  if (segments[0] === "projects" && segments[1] && segments.length === 2)
    return <ProjectRead projectId={segments[1]} />;
  return (
    <div className="aw-stack">
      <PageHeading
        title="Page not found"
        description="This page is not available in the current workspace."
      />
      <LinkButton href={base}>Return to overview</LinkButton>
    </div>
  );
}
