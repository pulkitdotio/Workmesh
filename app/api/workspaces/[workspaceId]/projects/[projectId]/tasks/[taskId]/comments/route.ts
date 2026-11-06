import { authenticatedRoute } from "@/lib/api/authenticated-route";
import { readJson } from "@/lib/api/body";
import { queryInput } from "@/lib/api/cursor";
import { paginatedResponse } from "@/lib/api/responses";
import { commentService } from "@/modules/comments/runtime";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
type Params = { workspaceId: string; projectId: string; taskId: string };
export const GET = authenticatedRoute(
  async (request, actor, { workspaceId, projectId, taskId }: Params) =>
    (await commentService()).list(
      actor,
      workspaceId,
      projectId,
      taskId,
      queryInput(request),
    ),
  { serialize: paginatedResponse },
);
export const POST = authenticatedRoute(
  async (request, actor, { workspaceId, projectId, taskId }: Params) =>
    (await commentService()).create(
      actor,
      workspaceId,
      projectId,
      taskId,
      await readJson(request, 32768),
    ),
  { status: 201 },
);
