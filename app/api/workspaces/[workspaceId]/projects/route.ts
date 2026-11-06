import { authenticatedRoute } from "@/lib/api/authenticated-route";
import { readJson } from "@/lib/api/body";
import { queryInput } from "@/lib/api/cursor";
import { paginatedResponse } from "@/lib/api/responses";
import { projectService } from "@/modules/projects/runtime";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
type Params = { workspaceId: string };
export const GET = authenticatedRoute(
  async (request, actor, { workspaceId }: Params) =>
    (await projectService()).list(actor, workspaceId, queryInput(request)),
  { serialize: paginatedResponse },
);
export const POST = authenticatedRoute(
  async (request, actor, { workspaceId }: Params) =>
    (await projectService()).create(
      actor,
      workspaceId,
      await readJson(request, 32768),
    ),
  { status: 201 },
);
