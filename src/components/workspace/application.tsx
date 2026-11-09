"use client";
import { WorkspaceBoundary, useWorkspace } from "./shell";
import { AccountView, ProjectIndex, WorkspaceOverview } from "./basic-views";
import { LinkButton, PageHeading } from "./ui";
import { ProjectWorkspace } from "./work-management";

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
  if (segments[0] === "projects" && segments[1] && segments.length <= 3)
    return (
      <ProjectWorkspace
        key={segments[1]}
        projectId={segments[1]}
        view={segments[2] ?? "overview"}
      />
    );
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
