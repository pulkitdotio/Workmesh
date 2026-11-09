"use client";
import { WorkspaceBoundary, useWorkspace } from "./shell";
import { AccountView, ProjectIndex, WorkspaceOverview } from "./basic-views";
import { LinkButton, PageHeading } from "./ui";
import { ProjectWorkspace } from "./work-management";
import { PlanStudio } from "./plan-studio";
import { KnowledgeScreen } from "./knowledge-documents";
import { TeamScreen } from "./team";
import { ActivityScreen, WorkspaceSettings } from "./management";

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
  if (segments.length === 1 && segments[0] === "team") return <TeamScreen />;
  if (segments.length === 1 && segments[0] === "activity")
    return <ActivityScreen />;
  if (segments.length === 1 && segments[0] === "settings")
    return <WorkspaceSettings />;
  if (segments[0] === "plan-studio" && segments.length <= 2)
    return (
      <PlanStudio key={segments[1] ?? "compose"} proposalId={segments[1]} />
    );
  if (segments[0] === "knowledge") {
    if (segments.length === 1) return <KnowledgeScreen />;
    if (
      segments.length === 2 &&
      ["new", "search", "ask"].includes(segments[1] ?? "")
    )
      return <KnowledgeScreen view={segments[1]} />;
    if (segments[1] === "documents" && segments[2] && segments.length === 3)
      return <KnowledgeScreen documentId={segments[2]} />;
  }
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
