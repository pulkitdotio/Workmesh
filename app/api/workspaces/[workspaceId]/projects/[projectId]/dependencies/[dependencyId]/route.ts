import { authenticatedRoute } from "@/lib/api/authenticated-route";
import { dependencyService } from "@/modules/dependency-graph/runtime";
export const runtime = "nodejs";
export const dynamic = "force-dynamic";
type Params = { workspaceId: string; projectId: string; dependencyId: string };
export const DELETE = authenticatedRoute(
  async (_request, actor, { workspaceId, projectId, dependencyId }: Params) =>
    (await dependencyService()).remove(
      actor,
      workspaceId,
      projectId,
      dependencyId,
    ),
);
