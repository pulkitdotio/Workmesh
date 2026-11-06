import { authenticatedRoute } from "@/lib/api/authenticated-route";
import { readJson } from "@/lib/api/body";
import { queryInput } from "@/lib/api/cursor";
import { paginatedResponse } from "@/lib/api/responses";
import { dependencyService } from "@/modules/dependency-graph/runtime";
export const runtime = "nodejs";
export const dynamic = "force-dynamic";
type Params = { workspaceId: string; projectId: string };
export const GET = authenticatedRoute(
  async (request, actor, { workspaceId, projectId }: Params) =>
    (await dependencyService()).list(
      actor,
      workspaceId,
      projectId,
      queryInput(request),
    ),
  { serialize: paginatedResponse },
);
export const POST = authenticatedRoute(
  async (request, actor, { workspaceId, projectId }: Params) =>
    (await dependencyService()).create(
      actor,
      workspaceId,
      projectId,
      await readJson(request),
    ),
  { status: 201 },
);
