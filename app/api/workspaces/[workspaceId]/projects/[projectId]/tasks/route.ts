import { authenticatedRoute } from "@/lib/api/authenticated-route";
import { readJson } from "@/lib/api/body";
import { queryInput } from "@/lib/api/cursor";
import { paginatedResponse } from "@/lib/api/responses";
import { taskService } from "@/modules/tasks/runtime";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
type Params = { workspaceId: string; projectId: string };
export const GET = authenticatedRoute(
  async (request, actor, { workspaceId, projectId }: Params) =>
    (await taskService()).list(
      actor,
      workspaceId,
      projectId,
      queryInput(request),
    ),
  { serialize: paginatedResponse },
);
export const POST = authenticatedRoute(
  async (request, actor, { workspaceId, projectId }: Params) =>
    (await taskService()).create(
      actor,
      workspaceId,
      projectId,
      await readJson(request, 32768),
    ),
  { status: 201 },
);
