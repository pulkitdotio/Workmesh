import { authenticatedRoute } from "@/lib/api/authenticated-route";
import { readJson } from "@/lib/api/body";
import { taskService } from "@/modules/tasks/runtime";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
type Params = { workspaceId: string; projectId: string; taskId: string };
export const GET = authenticatedRoute(
  async (_request, actor, { workspaceId, projectId, taskId }: Params) =>
    (await taskService()).get(actor, workspaceId, projectId, taskId),
);
export const PATCH = authenticatedRoute(
  async (request, actor, { workspaceId, projectId, taskId }: Params) =>
    (await taskService()).update(
      actor,
      workspaceId,
      projectId,
      taskId,
      await readJson(request, 32768),
    ),
);
export const DELETE = authenticatedRoute(
  async (_request, actor, { workspaceId, projectId, taskId }: Params) =>
    (await taskService()).remove(actor, workspaceId, projectId, taskId),
);
