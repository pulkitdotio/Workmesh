import { authenticatedRoute } from "@/lib/api/authenticated-route";
import { queryInput } from "@/lib/api/cursor";
import { dependencyService } from "@/modules/dependency-graph/runtime";
export const runtime = "nodejs";
export const dynamic = "force-dynamic";
type Params = { workspaceId: string; projectId: string };
export const GET = authenticatedRoute(
  async (request, actor, { workspaceId, projectId }: Params) =>
    (await dependencyService()).risks(
      actor,
      workspaceId,
      projectId,
      queryInput(request),
    ),
);
