import { authenticatedRoute } from "@/lib/api/authenticated-route";
import { readJson } from "@/lib/api/body";
import { projectService } from "@/modules/projects/runtime";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
type Params = { workspaceId: string; projectId: string };
export const GET = authenticatedRoute(
  async (_request, actor, { workspaceId, projectId }: Params) =>
    (await projectService()).get(actor, workspaceId, projectId),
);
export const PATCH = authenticatedRoute(
  async (request, actor, { workspaceId, projectId }: Params) =>
    (await projectService()).update(
      actor,
      workspaceId,
      projectId,
      await readJson(request, 32768),
    ),
);
export const DELETE = authenticatedRoute(
  async (_request, actor, { workspaceId, projectId }: Params) =>
    (await projectService()).remove(actor, workspaceId, projectId),
);
