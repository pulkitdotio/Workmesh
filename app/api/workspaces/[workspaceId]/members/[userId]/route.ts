import { authenticatedRoute } from "@/lib/api/authenticated-route";
import { readJson } from "@/lib/api/body";
import { workspaceService } from "@/modules/workspaces/runtime";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
type Params = { workspaceId: string; userId: string };
export const PATCH = authenticatedRoute(
  async (request, actor, { workspaceId, userId }: Params) =>
    (await workspaceService()).changeRole(
      actor,
      workspaceId,
      userId,
      await readJson(request),
    ),
);
export const DELETE = authenticatedRoute(
  async (_request, actor, { workspaceId, userId }: Params) =>
    (await workspaceService()).removeMember(actor, workspaceId, userId),
);
