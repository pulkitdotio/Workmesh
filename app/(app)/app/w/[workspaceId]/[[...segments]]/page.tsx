import { WorkspaceApplication } from "@/components/workspace/application";
export default async function WorkspacePage({
  params,
}: {
  params: Promise<{ workspaceId: string; segments?: string[] }>;
}) {
  const { workspaceId, segments = [] } = await params;
  return <WorkspaceApplication workspaceId={workspaceId} segments={segments} />;
}
